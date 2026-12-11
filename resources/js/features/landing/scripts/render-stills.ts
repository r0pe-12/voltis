/**
 * The stills of the static story (MOTION §4 and §6, plan Task 12): every
 * chapter of the scene, and chapter 3 turned to each side, in 1440 × 900 and
 * 390 × 844 (drawn at 2×), shot from our own scene in still mode (`/?still=N[&side=…]`)
 * with headless Chrome and squeezed by `cwebp` to at most 120 KB.
 *
 *     node resources/js/features/landing/scripts/render-stills.ts --base=https://voltis-landing.test
 *
 * Writes `public/landing/stills/ch{N}[-{side}]-{1440|390}.webp`. Runs only
 * fixed programs with fixed arguments (`execFileSync`/`spawn`, no shell).
 *
 * One file without relative imports, run by Node 24 directly; `main()` runs
 * only when the file is started.
 */
import { execFileSync, spawn } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MAX_BYTES = 120 * 1024;

/** `cwebp -q` from 75 down to 50 until the file fits. */
const QUALITIES = [75, 70, 65, 60, 55, 50];

const SIZES = [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
] as const;

const READY_TIMEOUT_MS = 30_000;

export type StillJob = {
    /** `ch3-east-390`: the file name without `.webp`. */
    name: string;
    /** `?still=3&side=east` */
    query: string;
    width: number;
    height: number;
};

/** The 20 stills: ch1…ch7 and ch3 to the other three sides, in two sizes. */
export function stillJobs(): StillJob[] {
    const shots = [
        ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({
            name: `ch${n}`,
            query: `?still=${n}`,
        })),
        ...['southeast', 'east', 'north'].map((side) => ({
            name: `ch3-${side}`,
            query: `?still=3&side=${side}`,
        })),
    ];

    return SIZES.flatMap(({ width, height }) =>
        shots.map(({ name, query }) => ({
            name: `${name}-${width}`,
            query,
            width,
            height,
        })),
    );
}

type Cdp = {
    send: (
        method: string,
        params?: Record<string, unknown>,
        sessionId?: string,
    ) => Promise<Record<string, unknown>>;
    on: (listener: (message: Record<string, unknown>) => void) => void;
    close: () => void;
};

async function startChrome(profile: string) {
    const chrome = spawn(
        CHROME,
        [
            '--headless=new',
            `--user-data-dir=${profile}`,
            '--remote-debugging-port=0',
            '--hide-scrollbars',
            '--ignore-certificate-errors',
            '--no-first-run',
            '--no-default-browser-check',
            '--use-angle=metal',
            '--enable-gpu',
            '--ignore-gpu-blocklist',
            '--window-size=1440,900',
            'about:blank',
        ],
        { stdio: ['ignore', 'ignore', 'pipe'] },
    );

    const url = await new Promise<string>((done, fail) => {
        let output = '';
        const timer = setTimeout(
            () => fail(new Error('Chrome did not start.')),
            20_000,
        );
        chrome.stderr.on('data', (chunk: Buffer) => {
            output += chunk.toString();
            const match = output.match(/DevTools listening on (ws:\/\/\S+)/);

            if (match !== null) {
                clearTimeout(timer);
                done(match[1]);
            }
        });
    });

    const socket = new WebSocket(url);
    await new Promise((done) =>
        socket.addEventListener('open', done, { once: true }),
    );

    let id = 0;
    const pending = new Map<
        number,
        { done: (r: Record<string, unknown>) => void; fail: (e: Error) => void }
    >();
    const listeners: ((message: Record<string, unknown>) => void)[] = [];

    socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as Record<
            string,
            unknown
        > & { id?: number; error?: unknown; result?: Record<string, unknown> };
        const waiting =
            message.id === undefined ? undefined : pending.get(message.id);

        if (waiting !== undefined && message.id !== undefined) {
            pending.delete(message.id);

            if (message.error !== undefined) {
                waiting.fail(new Error(JSON.stringify(message.error)));
            } else {
                waiting.done(message.result ?? {});
            }

            return;
        }

        listeners.forEach((listener) => listener(message));
    });

    const cdp: Cdp = {
        send: (method, params = {}, sessionId) =>
            new Promise((done, fail) => {
                id += 1;
                pending.set(id, { done, fail });
                socket.send(JSON.stringify({ id, method, params, sessionId }));
            }),
        on: (listener) => listeners.push(listener),
        close: () => {
            socket.close();
            chrome.kill('SIGKILL');
        },
    };

    return cdp;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Opens the still in a fresh tab, waits for `data-still-ready`, shoots a PNG. */
async function shoot(cdp: Cdp, base: string, job: StillJob): Promise<Buffer> {
    const { targetId } = (await cdp.send('Target.createTarget', {
        url: 'about:blank',
    })) as { targetId: string };
    const { sessionId } = (await cdp.send('Target.attachToTarget', {
        targetId,
        flatten: true,
    })) as { sessionId: string };
    const send = (method: string, params?: Record<string, unknown>) =>
        cdp.send(method, params, sessionId);
    const errors: string[] = [];

    cdp.on((message) => {
        if (
            message.sessionId === sessionId &&
            message.method === 'Runtime.exceptionThrown'
        ) {
            errors.push(JSON.stringify(message.params));
        }
    });

    const phone = job.width < job.height;
    await send('Runtime.enable');
    await send('Page.enable');
    // A phone's still is drawn at 2× (780 × 1688): sharp on a 3× screen.
    await send('Emulation.setDeviceMetricsOverride', {
        width: job.width,
        height: job.height,
        deviceScaleFactor: phone ? 2 : 1,
        mobile: phone,
    });

    if (phone) {
        await send('Emulation.setTouchEmulationEnabled', {
            enabled: true,
            maxTouchPoints: 5,
        });
        await send('Emulation.setEmulatedMedia', {
            features: [
                { name: 'hover', value: 'none' },
                { name: 'pointer', value: 'coarse' },
            ],
        });
    }

    await send('Page.navigate', { url: new URL(`/${job.query}`, base).href });

    const deadline = Date.now() + READY_TIMEOUT_MS;
    let ready = false;

    while (!ready && Date.now() < deadline) {
        await sleep(500);
        const { result } = (await send('Runtime.evaluate', {
            expression:
                "document.documentElement.dataset.stillReady === 'true'",
            returnByValue: true,
        })) as { result: { value?: boolean } };
        ready = result.value === true;
    }

    if (!ready) {
        throw new Error(
            `${job.name}: the still was not ready in time. ${errors.join(' ')}`,
        );
    }

    // The DOM labels of chapter 7 follow the drawn frame.
    await sleep(300);
    const { data } = (await send('Page.captureScreenshot', {
        format: 'png',
    })) as { data: string };
    await cdp.send('Target.closeTarget', { targetId });

    return Buffer.from(data, 'base64');
}

/** `cwebp` from quality 75 down to 50 until the file is at most 120 KB. */
function toWebp(png: string, webp: string): { quality: number; bytes: number } {
    for (const quality of QUALITIES) {
        execFileSync('cwebp', [
            '-quiet',
            '-m',
            '6',
            '-q',
            String(quality),
            png,
            '-o',
            webp,
        ]);
        const bytes = statSync(webp).size;

        if (bytes <= MAX_BYTES) {
            return { quality, bytes };
        }
    }

    throw new Error(`${webp} stays over 120 KB at quality 50.`);
}

async function main() {
    const flag = process.argv.find((arg) => arg.startsWith('--base='));

    if (flag === undefined) {
        throw new Error('Usage: render-stills.ts --base=<url of the landing>');
    }

    const base = flag.slice('--base='.length);
    const root = resolve(
        dirname(fileURLToPath(import.meta.url)),
        '../../../../..',
    );
    const out = join(root, 'public/landing/stills');
    const work = mkdtempSync(join(tmpdir(), 'voltis-stills-'));
    mkdirSync(out, { recursive: true });
    const cdp = await startChrome(join(work, 'profile'));

    try {
        for (const job of stillJobs()) {
            const png = join(work, `${job.name}.png`);
            writeFileSync(png, await shoot(cdp, base, job));
            const { quality, bytes } = toWebp(
                png,
                join(out, `${job.name}.webp`),
            );
            console.log(
                `${job.name}.webp  q${quality}  ${(bytes / 1024).toFixed(1)} KB`,
            );
        }
    } finally {
        cdp.close();
        await sleep(300);
        rmSync(work, { recursive: true, force: true });
    }
}

if (
    process.argv[1] !== undefined &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    await main();
}

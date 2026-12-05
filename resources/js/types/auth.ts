/** A Voltis account as the `users` table has it (magic link only, no password). */
export type User = {
    id: number;
    email: string;
    name: string | null;
};

/** The `auth` prop `HandleInertiaRequests` shares; `user` is null for a guest. */
export type Auth = {
    user: User | null;
};

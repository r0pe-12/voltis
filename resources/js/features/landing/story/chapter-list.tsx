import type { JSX } from 'react';
import { Dawn } from '../chapters/dawn';
import { GreenAgenda } from '../chapters/green-agenda';
import { Montenegro } from '../chapters/montenegro';
import { Panels } from '../chapters/panels';
import { Realtime } from '../chapters/realtime';
import { RoofSide } from '../chapters/roof-side';
import { SunAndShadows } from '../chapters/sun-and-shadows';
import type { ChapterId } from '../lib/chapters';

type ChapterComponent = (props: { id: ChapterId }) => JSX.Element;

/** The content of every chapter, in the order of the story. */
export const CHAPTER_CONTENT: readonly {
    id: ChapterId;
    Content: ChapterComponent;
}[] = [
    { id: 1, Content: Dawn },
    { id: 2, Content: SunAndShadows },
    { id: 3, Content: RoofSide },
    { id: 4, Content: Panels },
    { id: 5, Content: Realtime },
    { id: 6, Content: GreenAgenda },
    { id: 7, Content: Montenegro },
];

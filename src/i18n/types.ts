import type { en } from './en'

type Widen<T> = T extends string ? string : { [K in keyof T]: Widen<T[K]> }

/** Same keys as English, any string values. A missing German key is a type error. */
export type Messages = Widen<typeof en>

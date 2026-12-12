import { recallA } from './recall-econ-a.ts'
import { recallB } from './recall-econ-b.ts'
import { recallHr } from './recall-hr.ts'

// 速记问句在构建时按原卡顺序配对，仅当前章的问题进入页面。
export const recallPrompts: Readonly<Record<string, readonly string[]>> = { ...recallA, ...recallB, ...recallHr }

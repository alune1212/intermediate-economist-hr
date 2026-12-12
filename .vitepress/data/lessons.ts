import { econA } from './lessons-econ-a.ts'
import { econB } from './lessons-econ-b.ts'
import { hrLessons } from './lessons-hr.ts'

interface Prompt {
  readonly stem: string
  readonly why: string
}

interface Choice extends Prompt {
  readonly options: readonly string[]
  readonly answer: number
}

export interface Lesson {
  readonly topic: string
  readonly section: number
  readonly open: Choice
  readonly variant: Choice
  readonly transfer: Prompt
}

export const lessons: Readonly<Record<string, Lesson>> = { ...econA, ...econB, ...hrLessons }

// 以下两节没有可单独抽取的章测题，加练改用口述核对。
export const sectionPrompts: Readonly<Record<string, Prompt | undefined>> = {
  'econ-28:2': {
    stem: '投资人看报表评估经理是否尽责，银行看同一份报表决定是否续贷。两人关心的问题有什么不同？',
    why: '前者检查管理层受托责任的履行情况，后者用会计信息作经济决策。见《企业会计准则——基本准则》第四条。'
  },
  'hr-04:1': {
    stem: '双方就工资发生争议，劳动者不愿调解，可以申请劳动仲裁吗？需要交仲裁费吗？',
    why: '可以申请劳动仲裁，劳动争议仲裁不收费。见《劳动争议调解仲裁法》第五条、第五十三条。'
  }
}

import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import './custom.css'
import ChapterProgress from './components/ChapterProgress.vue'
import SyllabusBox from './components/SyllabusBox.vue'
import Quiz from './components/Quiz.vue'
import Dashboard from './components/Dashboard.vue'
import StudyPlan from './components/StudyPlan.vue'
import MistakeBook from './components/MistakeBook.vue'
import ProgressIO from './components/ProgressIO.vue'
import ChapterList from './components/ChapterList.vue'
import GuidedBlock from './components/GuidedBlock.vue'
import QuickCheck from './components/QuickCheck.vue'
import SourceBadge from './components/SourceBadge.vue'
import EconSupplyDemandLab from './components/EconSupplyDemandLab.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('ChapterProgress', ChapterProgress)
    app.component('SyllabusBox', SyllabusBox)
    app.component('Quiz', Quiz)
    app.component('Dashboard', Dashboard)
    app.component('StudyPlan', StudyPlan)
    app.component('MistakeBook', MistakeBook)
    app.component('ProgressIO', ProgressIO)
    app.component('ChapterList', ChapterList)
    app.component('GuidedBlock', GuidedBlock)
    app.component('QuickCheck', QuickCheck)
    app.component('SourceBadge', SourceBadge)
    app.component('EconSupplyDemandLab', EconSupplyDemandLab)
  }
} satisfies Theme

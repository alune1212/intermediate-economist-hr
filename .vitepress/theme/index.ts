import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import './tokens.css'
import './custom.css'
import Layout from './Layout.vue'
import ChapterProgress from './components/ChapterProgress.vue'
import SyllabusBox from './components/SyllabusBox.vue'
import Quiz from './components/Quiz.vue'
import Dashboard from './components/Dashboard.vue'
import HomeWorkbench from './components/HomeWorkbench.vue'
import StudyPlan from './components/StudyPlan.vue'
import MistakeBook from './components/MistakeBook.vue'
import ProgressIO from './components/ProgressIO.vue'
import ChapterList from './components/ChapterList.vue'
import SubjectNavLink from './components/SubjectNavLink.vue'
import { syncRouteSearch } from './navigation'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app, router }) {
    app.component('ChapterProgress', ChapterProgress)
    app.component('SyllabusBox', SyllabusBox)
    app.component('Quiz', Quiz)
    app.component('Dashboard', Dashboard)
    app.component('HomeWorkbench', HomeWorkbench)
    app.component('StudyPlan', StudyPlan)
    app.component('MistakeBook', MistakeBook)
    app.component('ProgressIO', ProgressIO)
    app.component('ChapterList', ChapterList)
    app.component('SubjectNavLink', SubjectNavLink)

    if (typeof window !== 'undefined') {
      syncRouteSearch()
      const prevAfter = router.onAfterRouteChange
      router.onAfterRouteChange = async (to: string) => {
        syncRouteSearch()
        if (prevAfter) await prevAfter(to)
      }
    }
  }
} satisfies Theme

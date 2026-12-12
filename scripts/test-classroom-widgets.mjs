// 回归测试：Quiz / QuickCheck / GuidedBlock / SyllabusBox / EconSupplyDemandLab 依据渲染、活动面板隔离、键盘无障碍与语义令牌
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { TestNode, Vue, loadVueModule, mountTestComponent, setupDomGlobals } from './vue-harness.mjs'

const { h } = Vue

const rootDir = fileURLToPath(new URL('../', import.meta.url))
setupDomGlobals()

const storeMod = loadVueModule(`${rootDir}/.vitepress/theme/store.ts`)
const quizCore = loadVueModule(`${rootDir}/.vitepress/theme/quiz-core.ts`)
const HomeWorkbench = loadVueModule(`${rootDir}/.vitepress/theme/components/HomeWorkbench.vue`).default
const Quiz = loadVueModule(`${rootDir}/.vitepress/theme/components/Quiz.vue`).default
const QuickCheck = loadVueModule(`${rootDir}/.vitepress/theme/components/QuickCheck.vue`).default
const GuidedBlock = loadVueModule(`${rootDir}/.vitepress/theme/components/GuidedBlock.vue`).default
const SyllabusBox = loadVueModule(`${rootDir}/.vitepress/theme/components/SyllabusBox.vue`).default
const EconSupplyDemandLab = loadVueModule(`${rootDir}/.vitepress/theme/components/EconSupplyDemandLab.vue`).default

function isVisibleNode(node) {
  let cur = node
  while (cur) {
    if (cur.props?.hidden) return false
    cur = cur.parent
  }
  return true
}

test('壳层挂载后才读取存档，已经挂载的大纲跟随恢复的阅读模式', async (t) => {
  const { storage } = setupDomGlobals()
  const backup = JSON.parse(storeMod.exportState())
  storage.set('ehr:v2', JSON.stringify({ ...backup, readingMode: 'review' }))
  let modeBeforeShellLoad
  const mounted = mountTestComponent({
    setup() {
      Vue.onMounted(() => {
        modeBeforeShellLoad = storeMod.state.readingMode
        storeMod.loadState()
      })
      return () => h(SyllabusBox, { id: 'hr-01' })
    }
  })
  t.after(async () => {
    mounted.unmount()
    await storeMod.resetState()
  })
  await mounted.nextTick()
  assert.equal(modeBeforeShellLoad, 'guided')
  assert.equal(storeMod.state.readingMode, 'review')
  const toggle = mounted.root.find((node) => node.tag === 'button' && node.props.class === 'ehr-syllabus-toggle')
  assert.equal(toggle?.props['aria-expanded'], 'true')
})

test('章节题库失败时可重试，切章后旧请求不能覆盖新题或错误状态', async (t) => {
  setupDomGlobals()
  const quizMod = loadVueModule(`${rootDir}/.vitepress/theme/quiz.ts`)
  const staleLoad = Promise.withResolvers()
  const calls = []
  t.mock.method(quizMod, 'loadQuiz', async (id, cache, signal) => {
    calls.push({ id, cache, signal })
    if (id === 'hr-01' && cache === 'default') throw new Error('临时断网')
    if (id === 'hr-01') return sampleQuizFile
    if (id === 'hr-02') return staleLoad.promise
    return { id, questions: [{ ...sampleQuizFile.questions[0], stem: '新章节题目' }] }
  })
  const chapter = Vue.ref('hr-01')
  const mounted = mountTestComponent({ render: () => h(Quiz, { id: chapter.value }) })
  t.after(mounted.unmount)
  await setImmediate()
  assert.match(mounted.root.textContent(), /本章题库加载失败/)
  mounted.root.find((n) => n.tag === 'button' && n.textContent() === '重试加载').click()
  await setImmediate()
  assert.equal(calls[1].cache, 'reload')
  assert.match(mounted.root.textContent(), /口头变更劳动合同/)
  assert.doesNotMatch(mounted.root.textContent(), /本章题库加载失败/)
  chapter.value = 'hr-02'
  await mounted.nextTick()
  chapter.value = 'hr-03'
  await setImmediate()
  assert.equal(calls[2].signal.aborted, true)
  staleLoad.resolve(sampleQuizFile)
  await setImmediate()
  assert.match(mounted.root.textContent(), /新章节题目/)
  assert.doesNotMatch(mounted.root.textContent(), /临时断网|本章题库加载失败|口头变更劳动合同/)
})

test('显式清空或导入结束旧错题重做轮次', async (t) => {
  setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()
  const emptyBackup = storeMod.exportState()
  const quizMod = loadVueModule(`${rootDir}/.vitepress/theme/quiz.ts`)
  const { mistakeKey } = loadVueModule(`${rootDir}/.vitepress/theme/mistake-identity.ts`)
  const MistakeBook = loadVueModule(`${rootDir}/.vitepress/theme/components/MistakeBook.vue`).default
  const unit = quizCore.flatten(sampleQuizFile)[0]
  const seedMistake = (key, wrong = 1) => storeMod.importState(JSON.stringify({
    ...JSON.parse(emptyBackup),
    mistakes: { [key]: { chapter: 'hr-01', addedAt: '2026-11-30', wrong, streak: 0 } }
  }))
  quizMod.quizIds.push('hr-01')
  t.after(() => quizMod.quizIds.pop())
  t.mock.method(quizMod, 'loadQuiz', async () => sampleQuizFile)
  const mounted = mountTestComponent(MistakeBook)
  t.after(mounted.unmount)
  for (const replace of [() => storeMod.resetState(), () => storeMod.importState(emptyBackup)]) {
    await seedMistake(mistakeKey(unit))
    await setImmediate()
    mounted.root.find((n) => n.tag === 'button' && n.textContent().trim() === '开始重做').click()
    await mounted.nextTick()
    assert.match(mounted.root.textContent(), /检查答案/)
    await replace()
    await mounted.nextTick()
    assert.doesNotMatch(mounted.root.textContent(), /检查答案|本轮重做共/)
    assert.equal(Object.keys(storeMod.state.mistakes).length, 0)
  }
  await seedMistake('hr-01-old', 2)
  await mounted.nextTick()
  assert.match(mounted.root.textContent(), /待核对的历史错题（1 条）/)
  assert.doesNotMatch(mounted.root.textContent(), /开始重做|错题本目前是空的/)
  mounted.root.find((n) => n.props['aria-label'] === '移除历史错题 hr-01-old').click()
  await mounted.nextTick()
  assert.equal(Object.keys(storeMod.state.mistakes).length, 0)
})

const sampleQuizFile = {
  id: 'hr-01',
  questions: [
    {
      id: 'hr-01-s1',
      type: 'single',
      stem: '口头变更劳动合同实际履行超过多久有效？',
      options: ['15日', '1个月', '3个月', '6个月'],
      answer: [1],
      explain: '实际履行口头变更超过1个月且合法有效。',
      origin: 'past-exam-adapted',
      basis: '《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》第43条'
    },
    {
      id: 'hr-01-c1',
      type: 'case',
      material: '某科技公司与员工解除劳动合同引发争议。'.repeat(4),
      origin: 'past-exam-adapted',
      basis: '《劳动合同法》第47条（案例父级依据）',
      items: [
        {
          id: 'hr-01-c1-1',
          stem: '高薪劳动者经济补偿年限上限为？',
          options: ['6年', '10年', '12年', '15年'],
          answer: [2],
          explain: '高薪双封顶年限最高不超过12年。'
        },
        {
          id: 'hr-01-c1-2',
          stem: '违法解除赔偿金标准为经济补偿标准的几倍？',
          options: ['1倍', '1.5倍', '2倍', '3倍'],
          answer: [2],
          explain: '违法解除按2倍支付赔偿金。',
          basis: '《劳动合同法》第87条（小题覆盖依据）'
        }
      ]
    }
  ]
}

for (const [name, component, props] of [
  ['首页学习路径', HomeWorkbench, {}],
  ['章节自测', Quiz, { units: quizCore.flatten(sampleQuizFile), id: 'hr-01' }]
]) {
  test(`${name}的方向键仅移焦，激活后更新选中面板`, async (t) => {
    const { doc, storage } = setupDomGlobals()
    storeMod.loadState()
    await storeMod.resetState()
    const mounted = mountTestComponent(component, props)
    t.after(mounted.unmount)
    await mounted.nextTick()

    const tablist = mounted.root.find((n) => n.props.role === 'tablist')
    const tabs = tablist.findAll((n) => n.props.role === 'tab')
    const panels = mounted.root.findAll((n) => n.props.role === 'tabpanel')
    assert.equal(tabs.length, 2)
    assert.equal(panels.length, 2)
    for (const [index, tab] of tabs.entries()) {
      assert.equal(tab.props['aria-controls'], panels[index].props.id)
      assert.equal(panels[index].props['aria-labelledby'], tab.props.id)
    }

    function checkSelection(focused, selected) {
      for (const [index, tab] of tabs.entries()) {
        assert.equal(tab.props.tabindex, index === focused ? 0 : -1)
        assert.equal(tab.props['aria-selected'], String(index === selected))
        assert.equal(Boolean(panels[index].props.hidden), index !== selected)
      }
    }

    async function press(tab, key, handled = true) {
      let prevented = false
      tabs[tab].dispatchEvent({ type: 'keydown', key, preventDefault() { prevented = true } })
      assert.equal(prevented, handled)
      await mounted.nextTick()
    }

    checkSelection(0, 0)
    if (component === HomeWorkbench) {
      assert.match(tabs[0].textContent(), /人力实务（3 站 19 章）/)
      assert.match(tabs[1].textContent(), /经济基础（6 板块 37 章）/)
      const mission = mounted.root.find((n) => n.tag === 'a' && n.textContent() === '先试一道工单题')
      assert.equal(mission.props.href, '/intermediate-economist-hr/02-hr-management/02-theory/ch07-motivation#first-question')
      const changed = mounted.root.find((n) => n.tag === 'a' && n.props.href?.endsWith('?filter=changed'))
      assert.equal(changed.props.href, '/intermediate-economist-hr/02-hr-management/?filter=changed')
      assert.match(changed.textContent(), /筛选 8 章变动/)
      assert.equal(panels[0].findAll((n) => n.props.class?.includes('ehr-stage-card')).length, 3)
      assert.equal(panels[1].findAll((n) => n.props.class?.includes('ehr-stage-card')).length, 6)
      assert.match(panels[0].textContent(), /进入本部分目录/)
      assert.match(panels[1].textContent(), /进入本板块目录/)
    } else {
      const answer = panels[0].find((n) => n.tag === 'input')
      answer.dispatchEvent({ type: 'change', target: answer })
      await mounted.nextTick()
    }

    tabs[0].focus()
    await press(0, 'ArrowLeft')
    assert.equal(doc.activeElement, tabs[1])
    checkSelection(1, 0)
    await press(1, 'Home')
    assert.equal(doc.activeElement, tabs[0])
    await press(0, 'End')
    assert.equal(doc.activeElement, tabs[1])
    await press(1, 'Escape', false)
    checkSelection(1, 0)
    tablist.contains = (node) => tabs.includes(node)
    tablist.dispatchEvent({ type: 'focusout', currentTarget: tablist, relatedTarget: tabs[1] })
    await mounted.nextTick()
    checkSelection(1, 0)
    tablist.dispatchEvent({ type: 'focusout', currentTarget: tablist, relatedTarget: null })
    await mounted.nextTick()
    checkSelection(0, 0)

    await press(0, 'ArrowRight')
    await press(1, 'Enter')
    checkSelection(1, 1)
    if (component === HomeWorkbench) {
      const changed = mounted.root.find((n) => n.tag === 'a' && n.props.href?.endsWith('?filter=changed'))
      assert.equal(changed.props.href, '/intermediate-economist-hr/01-economics-basics/?filter=changed')
      assert.match(changed.textContent(), /筛选 13 章变动/)
    } else {
      assert.equal(panels[1].find((n) => n.tag === 'input').props.checked, true)
      await setImmediate()
      assert.equal(JSON.parse(storage.get('ehr:v2')).quizMode, 'exam')
    }
    await press(1, 'ArrowLeft')
    await press(0, ' ')
    checkSelection(0, 0)
    if (component === Quiz) {
      storeMod.setQuizMode('exam')
      await mounted.nextTick()
      checkSelection(1, 1)
    }
  })
}

test('Quiz 在可见活动面板内分别精确渲染逐题闯关、整卷总览（含案例继承与覆盖）及错题重做的来源与依据', async () => {
  setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()
  storeMod.setQuizMode('instant')

  const units = quizCore.flatten(sampleQuizFile)
  const mounted = mountTestComponent(Quiz, { units, mode: 'chapter', id: 'hr-01' })
  await mounted.nextTick()

  // 逐题闯关活动面板（排除 hidden 的整卷面板）
  const checkBtn = mounted.root.find((n) => n.tag === 'button' && isVisibleNode(n) && n.textContent().includes('检查答案'))
  assert.ok(checkBtn, '逐题闯关可见面板应存在检查答案按钮')
  checkBtn.click()
  await mounted.nextTick()

  const visibleStepExplains = mounted.root.findAll(
    (n) => (n.props.class ?? '').includes('ehr-explain') && !(n.props.class ?? '').includes('ehr-explain-') && isVisibleNode(n)
  )
  assert.equal(visibleStepExplains.length, 1, '逐题闯关仅当前已判题目可见 1 处解析面板')
  assert.match(visibleStepExplains[0].textContent(), /历年真题考法（2026 新规核验）/)
  assert.match(visibleStepExplains[0].textContent(), /依据：《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》第43条/)
  const singleVerdicts = mounted.root.findAll((n) => (n.props.class ?? '').includes('ehr-opt-verdict') && isVisibleNode(n))
  assert.deepEqual(singleVerdicts.map((n) => n.textContent().trim()), ['正确答案'], '单选题未选中的标准答案应标为「正确答案」而非「漏选」')

  // 切换到整卷总览并交卷：仅统计可见的整卷面板内各题解析
  const paperTab = mounted.root.find((n) => n.props.role === 'tab' && n.textContent().includes('整卷总览'))
  paperTab.click()
  await mounted.nextTick()

  const submitBtn = mounted.root.find((n) => n.tag === 'button' && isVisibleNode(n) && n.textContent().includes('提交整卷并查看解析'))
  submitBtn.click()
  await mounted.nextTick()

  const visiblePaperExplains = mounted.root.findAll(
    (n) => (n.props.class ?? '').includes('ehr-explain') && !(n.props.class ?? '').includes('ehr-explain-') && isVisibleNode(n)
  )
  assert.equal(visiblePaperExplains.length, 3, '整卷交卷后可见面板内 3 道题均应各自展示解析')
  assert.match(visiblePaperExplains[0].textContent(), /依据：《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》第43条/)
  assert.match(visiblePaperExplains[1].textContent(), /依据：《劳动合同法》第47条（案例父级依据）/)
  assert.match(visiblePaperExplains[2].textContent(), /依据：《劳动合同法》第87条（小题覆盖依据）/)
  mounted.unmount()

  // 错题重做模式同样在可见面板内展示依据
  storeMod.setQuizMode('instant')
  const mistakesMount = mountTestComponent(Quiz, { units: [units[0]], mode: 'mistakes' })
  await mistakesMount.nextTick()
  const mCheck = mistakesMount.root.find((n) => n.tag === 'button' && isVisibleNode(n) && n.textContent().includes('检查答案'))
  mCheck.click()
  await mistakesMount.nextTick()
  const mistakeExplain = mistakesMount.root.find(
    (n) => (n.props.class ?? '').includes('ehr-explain') && !(n.props.class ?? '').includes('ehr-explain-') && isVisibleNode(n)
  )
  assert.match(mistakeExplain.textContent(), /依据：《最高人民法院关于审理劳动争议案件适用法律问题的解释（一）》第43条/)
  mistakesMount.unmount()
})

test('Quiz 两模式共享选择与解析，保留独立控件关联和逐题解析焦点', async (t) => {
  const { doc } = setupDomGlobals()
  storeMod.loadState()
  await storeMod.resetState()
  const units = quizCore.flatten(sampleQuizFile)
  units[1].answer = [0, 2]
  const mounted = mountTestComponent(Quiz, { units, mode: 'mistakes' })
  t.after(mounted.unmount)
  await mounted.nextTick()

  const tabs = mounted.root.findAll((n) => n.props.role === 'tab')
  const [step, paper] = mounted.root.findAll((n) => n.props.role === 'tabpanel')
  const radios = mounted.root.findAll((n) => n.tag === 'input' && n.props.type === 'radio')
  assert.equal(new Set(radios.map((n) => n.props.name)).size, 2)
  assert.equal(new Set(radios.map((n) => n.props.id)).size, 8)
  for (const radio of radios) {
    assert.ok(mounted.root.find((n) => n.tag === 'label' && n.props.for === radio.props.id))
  }

  const segments = mounted.root.findAll((n) => n.props.class?.includes('ehr-seg-pill'))
  segments[1].click()
  await mounted.nextTick()
  const inputs = (panel) => panel.findAll((n) => n.tag === 'input' && n.props.name?.endsWith(units[1].key))
  const stepInputs = inputs(step)
  const paperInputs = inputs(paper)
  assert.equal(stepInputs.length, 4)
  assert.equal(paperInputs.length, 4)
  assert.ok([...stepInputs, ...paperInputs].every((n) => n.props.type === 'checkbox'))
  assert.equal(paper.findAll((n) => n.props.class === 'ehr-material').length, 1)

  function pick(input) {
    input.dispatchEvent({ type: 'change', target: input })
  }

  pick(stepInputs[0])
  await mounted.nextTick()
  assert.equal(paperInputs[0].props.checked, true)
  tabs[1].click()
  await mounted.nextTick()
  pick(paperInputs[1])
  await mounted.nextTick()
  assert.equal(stepInputs[1].props.checked, true)
  pick(paperInputs[1])
  tabs[0].click()
  await mounted.nextTick()
  assert.equal(stepInputs[1].props.checked, undefined)

  step.find((n) => n.tag === 'button' && n.textContent().includes('检查答案')).click()
  await mounted.nextTick()
  assert.ok([...stepInputs, ...paperInputs].every((n) => n.props.disabled))
  assert.match(stepInputs[2].parent.props.class, /\bmissed\b/)
  assert.match(paperInputs[2].parent.props.class, /\bmissed\b/)
  // 判分后选项应呈现非颜色依赖且对读屏可见的文字状态徽章（WCAG 1.4.1，多选未选标为「漏选」）
  const stepVerdicts = step.findAll((n) => (n.props.class ?? '').includes('ehr-opt-verdict'))
  assert.deepEqual(stepVerdicts.map((n) => n.textContent().trim()), ['正确', '漏选'])
  assert.ok(stepVerdicts.every((n) => n.props['aria-hidden'] === undefined), '锁定后的选项正误徽章须对读屏可见')
  const explanation = (panel) => panel.find((n) => (n.props.class ?? '').split(' ').includes('ehr-explain'))
  const stepExplanation = explanation(step)
  const paperExplanation = explanation(paper)
  assert.equal(doc.activeElement, stepExplanation)
  assert.equal(stepExplanation.props.role, 'region')
  assert.equal(stepExplanation.props['aria-label'], '第 2 题判分与解析')
  assert.equal(stepExplanation.props.tabindex, '-1')
  assert.equal(paperExplanation.props.role, undefined)
  assert.equal(paperExplanation.props.tabindex, undefined)
  assert.equal(stepExplanation.textContent(), paperExplanation.textContent())
  assert.match(stepExplanation.textContent(), /少选，得 0.5 分（满分 2 分）/)
})

test('QuickCheck 使用原生按钮支持直接改选、稳定可访问名称、状态播报、依据展示与重选回焦且不写错题本', async () => {
  const { doc } = setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()
  storeMod.setReadingMode('guided')

  const mounted = mountTestComponent(QuickCheck, {
    title: '点动与线动快断',
    stem: '自身价格下降引起哪种变动？',
    options: ['整条需求曲线右移', '沿原有需求曲线点动', '供给曲线左移', '均衡价格不变'],
    answer: 1,
    explain: '自身价格变动只引起沿曲线的点动。',
    basis: '2026版考试大纲第2章第1节'
  })
  await mounted.nextTick()

  const optButtons = mounted.root.findAll((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-quick-opt'))
  assert.equal(optButtons.length, 4)

  // 首次误选 A
  optButtons[0].click()
  await mounted.nextTick()
  assert.equal(optButtons[0].props['aria-pressed'], 'true')
  assert.equal(optButtons[1].props['aria-pressed'], 'false')
  assert.equal(optButtons[0].props.disabled, undefined)
  const badges = mounted.root.findAll((n) => (n.props.class ?? '').includes('ehr-quick-opt-verdict'))
  assert.equal(badges.length, 2)
  assert.ok(badges.every((b) => b.props['aria-hidden'] === 'true'))

  const liveRegion = mounted.root.find((n) => n.props.role === 'status')
  assert.match(liveRegion.textContent(), /已选 A，判断有误，正确选项是 B/)
  assert.match(mounted.root.textContent(), /依据：2026版考试大纲第2章第1节/)
  assert.equal(Object.keys(storeMod.state.mistakes).length, 0)

  // 直接改选 B（无需先点重选）
  optButtons[1].click()
  await mounted.nextTick()
  assert.equal(optButtons[1].props['aria-pressed'], 'true')
  assert.equal(optButtons[0].props['aria-pressed'], 'false')
  assert.match(liveRegion.textContent(), /已选 B，判断准确/)

  // 激活「重选」清空后，焦点自动回到首个选项按钮且可继续再次作答
  const resetBtn = mounted.root.find((n) => n.tag === 'button' && n.textContent().trim() === '重选')
  assert.ok(resetBtn)
  resetBtn.click()
  await mounted.nextTick()
  assert.equal(doc.activeElement, optButtons[0], '重选按钮卸载后焦点应回到首个选项按钮')
  assert.equal(optButtons[1].props['aria-pressed'], 'false')
  assert.equal(Object.keys(storeMod.state.mistakes).length, 0)
  mounted.unmount()
})

test('GuidedBlock 与 SyllabusBox 在沉浸读书/备考冲刺双模式下均可双向折叠展开并同步 aria-expanded 与 inert', async () => {
  setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()
  storeMod.setReadingMode('guided')

  const guided = mountTestComponent(
    GuidedBlock,
    { title: '第一幕：咖啡馆账本', tag: '主线案例' },
    { default: () => h('p', '导学故事正文') }
  )
  const syllabus = mountTestComponent(SyllabusBox, { id: 'hr-01' })
  await guided.nextTick()

  // 沉浸读书模式：导学展开，考纲默认折叠
  assert.equal(guided.root.find((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-guided-head')), null)
  const syllabusBtn = syllabus.root.find((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-syllabus-toggle'))
  assert.equal(syllabusBtn.props['aria-expanded'], 'false')

  // 切换至备考冲刺模式：导学变为原生 button 并折叠；考纲自动展开，且手动点击收起按钮可正常折叠！
  storeMod.setReadingMode('review')
  await guided.nextTick()

  const headBtn = guided.root.find((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-guided-head'))
  assert.ok(headBtn, '冲刺模式应渲染原生 button 摘要条')
  assert.equal(headBtn.find((n) => n.tag === 'div'), null, 'button 内部不得嵌套块级 div')
  assert.equal(headBtn.props['aria-expanded'], 'false')
  assert.equal(syllabusBtn.props['aria-expanded'], 'true')

  syllabusBtn.click()
  await syllabus.nextTick()
  assert.equal(syllabusBtn.props['aria-expanded'], 'false', '备考冲刺模式下点击收起考纲应更新 aria-expanded=false')
  const syllabusBody = syllabus.root.find((n) => (n.props.class ?? '').includes('ehr-collapsible'))
  assert.equal(syllabusBody.props.inert, true)

  headBtn.click()
  await guided.nextTick()
  assert.equal(headBtn.props['aria-expanded'], 'true')

  guided.unmount()
  syllabus.unmount()
})

test('EconSupplyDemandLab 零硬编码色值、零 <12px 标签、双面板出处完整，且基准售价不显示无定义弧弹性数值', async () => {
  const labSource = readFileSync(`${rootDir}/.vitepress/theme/components/EconSupplyDemandLab.vue`, 'utf8')
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(labSource), false, 'EconSupplyDemandLab.vue 不得残留硬编码十六进制色值')
  assert.equal(/font-size="1[01]/.test(labSource), false, 'EconSupplyDemandLab.vue SVG 标注字号不得小于 12px')

  setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()
  storeMod.setReadingMode('guided')

  const mounted = mountTestComponent(EconSupplyDemandLab)
  await mounted.nextTick()

  const svg1 = mounted.root.find((n) => n.tag === 'svg')
  assert.equal(svg1.props.role, 'img')
  assert.match(mounted.root.textContent(), /2026版《经济基础知识》第2章第1至3节/)

  const chips = mounted.root.findAll((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-chip'))
  assert.equal(chips[0].props['aria-pressed'], 'true')
  assert.equal(chips[1].props['aria-pressed'], 'false')

  // 切换到面板 2：验证滑块标签关联，并验证调回基准价（P1=60 与 P1=6）时提示未调价而非假弹性数值
  const tabBtns = mounted.root.findAll((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-seg-btn'))
  tabBtns[1].click()
  await mounted.nextTick()

  const svg2 = mounted.root.find((n) => n.tag === 'svg')
  assert.equal(svg2.props.role, 'img')
  const label = mounted.root.find((n) => n.tag === 'label')
  let range = mounted.root.find((n) => n.tag === 'input' && n.props.type === 'range')
  assert.ok(label?.props.for && label.props.for === range?.props.id)
  assert.match(mounted.root.textContent(), /弧弹性 \|Ed\| ≈ 2\.20/)

  range.value = '60'
  range.dispatchEvent({ type: 'input', target: range })
  await mounted.nextTick()
  assert.match(mounted.root.textContent(), /未调价，无法计算弧弹性/)
  assert.match(mounted.root.textContent(), /未调价，两期总收入相等/)

  // 切换缺乏弹性分支并调至基准价 6
  const goodBtns = mounted.root.findAll((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-chip'))
  goodBtns[1].click()
  await mounted.nextTick()
  range = mounted.root.find((n) => n.tag === 'input' && n.props.type === 'range')
  range.value = '6'
  range.dispatchEvent({ type: 'input', target: range })
  await mounted.nextTick()
  assert.match(mounted.root.textContent(), /未调价，无法计算弧弹性/)
  assert.match(mounted.root.textContent(), /2026版《经济基础知识》第2章第4节/)
  mounted.unmount()
})

test('Quiz 逐题闯关跳题：案例题将焦点与滚动同步落于材料起点，普通题落于题干 legend', async () => {
  const { doc } = setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()
  storeMod.setQuizMode('instant')

  const units = quizCore.flatten(sampleQuizFile)
  const mounted = mountTestComponent(Quiz, { units, mode: 'chapter', id: 'hr-01' })
  await mounted.nextTick()

  const segPills = mounted.root.findAll((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-seg-pill'))
  assert.equal(segPills.length, 3)

  // 跳到第 2 题（案例题）：焦点与滚动均落于 .ehr-material 起点
  segPills[1].click()
  await mounted.nextTick()
  await mounted.nextTick()

  const stepMaterial = mounted.root.find(
    (n) => (n.props.class ?? '').includes('ehr-material') && isVisibleNode(n)
  )
  assert.ok(stepMaterial, '逐题闯关案例题应渲染可见案例材料容器')
  assert.equal(stepMaterial.props.tabindex, '-1')
  assert.equal(doc.activeElement, stepMaterial, '案例题跳题焦点应落于材料容器')
  assert.equal(TestNode.lastScrollCall?.node, stepMaterial, '案例题跳题滚动目标应与焦点一致落于材料容器')

  // 跳回第 1 题（普通单选题）：焦点与滚动均落于题干 legend
  segPills[0].click()
  await mounted.nextTick()
  await mounted.nextTick()

  const stepLegend = mounted.root.find(
    (n) => n.tag === 'legend' && (n.props.class ?? '').includes('ehr-q-legend') && isVisibleNode(n)
  )
  assert.ok(stepLegend)
  assert.equal(doc.activeElement, stepLegend, '普通题跳题焦点应落于题干 legend')
  assert.equal(TestNode.lastScrollCall?.node, stepLegend, '普通题跳题滚动目标应与焦点一致落于题干 legend')

  mounted.unmount()
})

test('ChapterProgress 专注精读切换同步状态与播报，HomeWorkbench 渲染亮/暗双 WebP 渐进图像', async () => {
  setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()

  const ChapterProgress = loadVueModule(`${rootDir}/.vitepress/theme/components/ChapterProgress.vue`).default
  const { focusReading, setFocusReading, syncFocusReadingClass } = loadVueModule(`${rootDir}/.vitepress/theme/reading-focus.ts`)
  setFocusReading(false)
  // 无 classList 的测试假 DOM 应安全静默返回
  assert.doesNotThrow(() => syncFocusReadingClass(true))

  const cp = mountTestComponent(ChapterProgress, { id: 'hr-01' })
  await cp.nextTick()
  const focusBtn = cp.root.find((n) => n.tag === 'button' && (n.props.class ?? '').includes('ehr-focus-toggle'))
  assert.ok(focusBtn, '应渲染专注精读切换按钮')
  assert.equal(focusBtn.props['aria-pressed'], 'false')
  focusBtn.click()
  await cp.nextTick()
  assert.equal(focusReading.value, true)
  assert.equal(focusBtn.props['aria-pressed'], 'true')
  assert.match(cp.root.textContent(), /已进入专注精读视图/)
  focusBtn.click()
  await cp.nextTick()
  assert.equal(focusReading.value, false)
  assert.match(cp.root.textContent(), /已退出专注精读视图/)
  cp.unmount()

  const hw = mountTestComponent(HomeWorkbench)
  await hw.nextTick()
  const pictures = hw.root.findAll((n) => n.tag === 'picture')
  assert.equal(pictures.length, 2, '首屏主视觉应同时挂载浅色与深色 picture 容器实现零闪烁切换')
  const sources = hw.root.findAll((n) => n.tag === 'source')
  assert.deepEqual(
    sources.map((s) => s.props.srcset),
    [
      '/intermediate-economist-hr/images/hero-equilibrium.webp',
      '/intermediate-economist-hr/images/hero-equilibrium-dark.webp'
    ]
  )
  hw.unmount()
})

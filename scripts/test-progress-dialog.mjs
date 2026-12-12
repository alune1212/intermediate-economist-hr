// 回归测试：ProgressIO / ExamDateDialog / LegalQuickDialog 原生弹窗时序（含异步排队 close 事件重开竞态、缺失 reviews 备份兼容与双轴可聚焦）
import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadVueModule, mountTestComponent, setupDomGlobals } from './vue-harness.mjs'

const rootDir = fileURLToPath(new URL('../', import.meta.url))
setupDomGlobals()

const storeMod = loadVueModule(`${rootDir}/.vitepress/theme/store.ts`)
const dialogMod = loadVueModule(`${rootDir}/.vitepress/theme/dialog.ts`)
const ProgressIO = loadVueModule(`${rootDir}/.vitepress/theme/components/ProgressIO.vue`).default
const ExamDateDialog = loadVueModule(`${rootDir}/.vitepress/theme/components/ExamDateDialog.vue`).default
const LegalQuickDialog = loadVueModule(`${rootDir}/.vitepress/theme/components/LegalQuickDialog.vue`).default

const flushMacrotask = () => new Promise((r) => setTimeout(r, 15))

function seedAllSixStateDomains() {
  storeMod.loadState()
  return storeMod.importState(JSON.stringify({
    progress: { 'hr-01': { status: 'done', firstDate: '2026-04-10', reviews: [true, false, false] } },
    quiz: { 'hr-01': { best: 9, total: 10, last: 9, at: '2026-04-10' } },
    mistakes: { 'hr-01-q1': { chapter: 'hr-01', addedAt: '2026-04-10', wrong: 1, streak: 0 } },
    examDate: '2026-11-08',
    readingMode: 'review',
    quizMode: 'exam'
  }))
}

test('ProgressIO 使用 closedby="closerequest" 原生弹窗，默认聚焦取消、完整列出 6 类状态、支持备份且遮罩点击不误关', async () => {
  const { doc } = setupDomGlobals()
  let confirmCalled = false
  globalThis.confirm = () => {
    confirmCalled = true
    return true
  }
  let downloadTriggered = false
  const origCreateElement = doc.createElement
  doc.createElement = (tag) => {
    const el = origCreateElement(tag)
    if (tag === 'a') {
      el.click = () => {
        downloadTriggered = true
      }
    }
    return el
  }

  await seedAllSixStateDomains()
  const mounted = mountTestComponent(ProgressIO)
  await mounted.nextTick()

  const triggerBtn = mounted.root.find((n) => n.tag === 'button' && n.textContent().trim() === '清空本地数据')
  const dialog = mounted.root.find((n) => n.tag === 'dialog')
  assert.ok(triggerBtn && dialog)
  assert.equal(dialog.props.closedby, 'closerequest')

  triggerBtn.click()
  await mounted.nextTick()

  assert.equal(confirmCalled, false, '不得调用阻塞式 window.confirm')
  assert.equal(dialog.open, true)

  const cancelBtn = dialog.find((n) => n.tag === 'button' && n.textContent().trim() === '取消')
  assert.equal(doc.activeElement, cancelBtn, '打开弹窗后初始焦点必须落在取消按钮')

  const bodyText = dialog.textContent()
  assert.match(bodyText, /章节学习进度（已标记 1 章）/)
  assert.match(bodyText, /复习打卡记录（已完成 1 次打卡）/)
  assert.match(bodyText, /自测成绩记录（已保存 1 章）/)
  assert.match(bodyText, /错题本记录（当前共 1 题）/)
  assert.match(bodyText, /自定义考试日期设置/)
  assert.match(bodyText, /阅读模式与做题模式偏好/)

  // 弹窗内快捷导出备份不关闭弹窗且不清空数据
  const backupBtn = dialog.find((n) => n.tag === 'button' && n.textContent().includes('先导出 JSON 备份'))
  backupBtn.click()
  await mounted.nextTick()
  assert.equal(downloadTriggered, true)
  assert.equal(dialog.open, true)
  assert.equal(storeMod.state.progress['hr-01']?.status, 'done')

  // 点击遮罩外侧不关闭确认弹窗
  dialog.getBoundingClientRect = () => ({ left: 100, right: 400, top: 100, bottom: 300 })
  dialog.dispatchEvent({ type: 'pointerdown', target: dialog, clientX: 10, clientY: 10 })
  dialog.dispatchEvent({ type: 'pointerup', target: dialog, clientX: 10, clientY: 10 })
  await mounted.nextTick()
  assert.equal(dialog.open, true)

  // Esc 原生关闭不修改任何状态，异步 close 事件派发后焦点回到实际触发按钮
  dialog.close()
  await flushMacrotask()
  await mounted.nextTick()
  assert.equal(dialog.open, false)
  assert.equal(doc.activeElement, triggerBtn)
  assert.equal(storeMod.state.progress['hr-01']?.status, 'done')
  assert.equal(storeMod.state.examDate, '2026-11-08')
  assert.equal(storeMod.state.readingMode, 'review')
  assert.equal(storeMod.state.quizMode, 'exam')
  mounted.unmount()
})

test('ProgressIO 在旧 close 事件排队尚未派发前同步重开弹窗，旧 close 回调与旧 260ms 定时器均不抢焦点、不关新窗、不删数据', async () => {
  const { doc } = setupDomGlobals()
  await seedAllSixStateDomains()

  const mounted = mountTestComponent(ProgressIO)
  await mounted.nextTick()

  const triggerBtn = mounted.root.find((n) => n.tag === 'button' && n.textContent().trim() === '清空本地数据')
  const dialog = mounted.root.find((n) => n.tag === 'dialog')
  const cancelBtn = dialog.find((n) => n.tag === 'button' && n.textContent().trim() === '取消')
  const confirmBtn = dialog.find((n) => n.tag === 'button' && n.textContent().trim() === '确认清空')

  // 打开 -> 点取消进入 260ms 关闭过渡 -> 原生 close() 排队异步 close 事件 -> 在异步事件执行前同步再次打开！
  triggerBtn.click()
  await mounted.nextTick()
  cancelBtn.click()
  assert.equal(dialog.getAttribute('data-closing'), '', '降级浏览器应进入 data-closing 退出过渡')

  dialog.close()
  // 注意：此时 close 宏任务尚未执行，立即同步点击触发器重新打开新会话
  triggerBtn.click()
  assert.equal(dialog.open, true)
  assert.equal(dialog.getAttribute('data-closing'), null, '重开前应同步移除 data-closing 并作废旧定时器')

  // 让上一轮排队的 close 宏任务以及超过 260ms 的计时器全部跑完
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(dialog.open, true, '260ms 后新一轮弹窗仍须保持打开')
  assert.equal(doc.activeElement, cancelBtn, '旧 close 宏任务不得抢走新弹窗内取消按钮的焦点')
  assert.equal(storeMod.state.progress['hr-01']?.status, 'done')
  assert.equal(Object.keys(storeMod.state.mistakes).length, 1)

  // 子场景 A：原生 close() -> 同步重开 -> 在旧 close 宏任务派发前立即点「取消」进入新退出过渡
  // 旧 close 宏任务到达时不得清掉新会话的 260ms 定时器，300ms 后新会话应如期关闭！
  dialog.close()
  triggerBtn.click()
  cancelBtn.click()
  assert.equal(dialog.getAttribute('data-closing'), '')
  // 子场景 B：处于取消退出过渡期间即使强行调用/点击确认按钮，confirmArmed 已解除，绝不可误删数据！
  confirmBtn.props.onClick?.()
  await new Promise((r) => setTimeout(r, 300))
  await flushMacrotask()
  assert.equal(dialog.open, false, '旧 close 事件不得打断新会话的取消关闭定时器')
  assert.equal(storeMod.state.progress['hr-01']?.status, 'done', '取消过渡期间点击确认按钮绝不可清空数据')

  // 重新打开并正式点击确认清空：同步单次清空全部 6 类状态并在 close 事件后归还触发器焦点
  triggerBtn.click()
  await mounted.nextTick()
  confirmBtn.click()
  await flushMacrotask()
  await mounted.nextTick()

  assert.equal(dialog.open, false)
  assert.equal(dialog.returnValue, '')
  assert.equal(doc.activeElement, triggerBtn)
  assert.deepEqual(storeMod.state.progress, {})
  assert.deepEqual(storeMod.state.quiz, {})
  assert.deepEqual(storeMod.state.mistakes, {})
  assert.equal(storeMod.state.examDate, undefined)
  assert.equal(storeMod.state.readingMode, 'guided')
  assert.equal(storeMod.state.quizMode, 'instant')
  mounted.unmount()
})

test('ExamDateDialog 保存新日期后在旧 close 事件派发前立即重开不会丢失已提交的新日期', async () => {
  const { doc } = setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()

  const opener = doc.createElement('button')
  doc.body.children.push(opener)
  opener.parent = doc.body

  const mounted = mountTestComponent(ExamDateDialog)
  await mounted.nextTick()

  dialogMod.openExamDateDialog(opener)
  await mounted.nextTick()

  const dialog = mounted.root.find((n) => n.tag === 'dialog')
  const dateInput = dialog.find((n) => n.tag === 'input' && n.props.type === 'date')
  const form = dialog.find((n) => n.tag === 'form')
  assert.ok(dialog && dateInput && form)

  dateInput.value = '2027-02-29'
  dateInput.dispatchEvent({ type: 'input', target: dateInput })
  form.dispatchEvent({ type: 'submit', preventDefault() {} })
  await mounted.nextTick()
  assert.match(dialog.textContent(), /请选择有效的目标考试日期/)
  assert.equal(dateInput.props['aria-invalid'], 'true', '校验失败时输入框应暴露 aria-invalid="true"')
  assert.equal(dateInput.props['aria-describedby'], 'ehr-exam-date-error', '校验失败时输入框应通过 aria-describedby 关联错误提示')
  assert.equal(dialog.open, true)
  assert.equal(storeMod.state.examDate, undefined)

  // 修改草稿日期并提交保存（进入 260ms 关闭过渡）
  dateInput.value = '2027-11-20'
  dateInput.dispatchEvent({ type: 'input', target: dateInput })
  await mounted.nextTick()
  form.dispatchEvent({ type: 'submit', preventDefault() {} })
  assert.equal(storeMod.state.examDate, '2027-11-20', '点击保存后应同步持久化新日期')

  // 模拟原生 close() 后在排队 close 事件尚未派发前立即再次打开弹窗
  dialog.close('save')
  dialogMod.openExamDateDialog(opener)
  await mounted.nextTick()

  // 等待旧 close 宏任务与 300ms 过渡兜底结束
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(dialog.open, true)
  assert.equal(storeMod.state.examDate, '2027-11-20', '重开后已保存的新考试日期不得被旧关闭回调覆盖丢失')
  // 点击取消进入 260ms 退出过渡期间，即使键盘/脚本再次触发 submit 或恢复默认，也不得覆盖已保存日期
  const cancelBtn = dialog.find((n) => n.tag === 'button' && n.textContent().trim() === '取消')
  cancelBtn.click()
  assert.equal(dialog.getAttribute('data-closing'), '')
  assert.equal(dialog.inert, true, '退出过渡期间 dialog.inert 应为 true 以屏蔽键盘误触')
  dateInput.value = '2029-01-01'
  dateInput.dispatchEvent({ type: 'input', target: dateInput })
  form.dispatchEvent({ type: 'submit', preventDefault() {} })
  assert.equal(storeMod.state.examDate, '2027-11-20', '取消退出过渡期间再次提交不得改写已保存考试日期')
  mounted.unmount()
})

test('ProgressIO 导入缺失 reviews 数组的旧版备份时自动规范化且面板保持完整可用', async () => {
  setupDomGlobals()
  storeMod.loadState()
  storeMod.resetState()

  const mounted = mountTestComponent(ProgressIO)
  await mounted.nextTick()

  storeMod.importState(JSON.stringify({ progress: { 'hr-01': { status: 'done' }, 'econ-01': { status: 'learning' } } }))
  await mounted.nextTick()

  assert.deepEqual(storeMod.state.progress['hr-01'].reviews, [false, false, false])
  const dialog = mounted.root.find((n) => n.tag === 'dialog')
  assert.ok(dialog, '导入缺失 reviews 的备份后 ProgressIO 面板仍须正常渲染')
  assert.match(dialog.textContent(), /章节学习进度（已标记 2 章）/)
  assert.match(dialog.textContent(), /复习打卡记录（已完成 0 次打卡）/)
  mounted.unmount()
})

test('ProgressIO 校验后先预览待恢复的记录，取消或备份损坏时保留现有进度', async () => {
  const { doc } = setupDomGlobals()
  await seedAllSixStateDomains()
  const version = storeMod.stateVersion.value
  const mounted = mountTestComponent(ProgressIO)
  const dialog = mounted.root.find(n => n.tag === 'dialog')
  const input = mounted.root.find(n => n.tag === 'input')
  const button = title => mounted.root.find(n => n.tag === 'button' && n.textContent().trim() === title)
  const preview = async text => {
    button('导入 JSON').click()
    input.files = [{ text: async () => text }]
    await input.props.onChange({ target: input })
    await mounted.nextTick()
  }
  const backup = JSON.stringify({
    progress: {}, mistakes: {}, quiz: {},
    ratings: { 'hr-07:1': { at: '2026-12-07', level: 'again' } },
    revisit: { 'hr-07:2': '2026-12-08' },
    weeks: { '2026-12-07': { week: '2026-12-07', hours: 2, summary: '回忆概念', difficulty: '', next: '' } }
  })
  await preview('{"app":')
  assert.equal(dialog.open, false)
  assert.match(mounted.root.textContent(), /当前记录没有改动/)
  await preview(backup)
  assert.equal(dialog.open, true)
  assert.equal(doc.activeElement, button('取消'))
  assert.match(dialog.textContent(), /速记卡自评 1 张，待练小节 1 节/)
  assert.match(dialog.textContent(), /模考 0 次，周复盘 1 篇/)
  assert.equal(storeMod.state.progress['hr-01'].status, 'done')
  dialog.close()
  await flushMacrotask()
  assert.equal(doc.activeElement, button('导入 JSON'))
  assert.equal(storeMod.stateVersion.value, version)
  await preview(backup)
  button('确认替换').click()
  await flushMacrotask()
  assert.equal(storeMod.stateVersion.value, version + 1)
  assert.equal(storeMod.state.progress['hr-01'], undefined)
  assert.equal(storeMod.state.weeks['2026-12-07'].hours, 2)
  button('清空本地数据').click()
  await mounted.nextTick()
  assert.match(dialog.textContent(), /模考 0 次，周复盘 1 篇/)
  button('确认清空').click()
  await flushMacrotask()
  assert.deepEqual(storeMod.state.weeks, {})
  mounted.unmount()
})

test('LegalQuickDialog 开窗重测纵向溢出，窗口缩放后更新停靠点，卸载时清理监听', async (t) => {
  setupDomGlobals()
  const add = t.mock.method(window, 'addEventListener')
  const remove = t.mock.method(window, 'removeEventListener')
  const mounted = mountTestComponent(LegalQuickDialog)
  await mounted.nextTick()

  const dialog = mounted.root.find((n) => n.tag === 'dialog')
  const wrap = mounted.root.find((n) => (n.props.class ?? '').includes('ehr-legal-table-wrap'))
  assert.ok(dialog && wrap)

  wrap.clientWidth = 800
  wrap.scrollWidth = 800
  wrap.clientHeight = 320
  wrap.scrollHeight = 560

  const thRows = wrap.findAll((n) => n.tag === 'th' && n.props.scope === 'row')
  assert.equal(thRows.length, 10, '每行首列须为 th[scope="row"]')

  mounted.vm.open()
  await mounted.nextTick()
  await mounted.nextTick()
  assert.equal(wrap.getAttribute('tabindex'), '0', '仅纵向溢出时也必须设置 tabindex=0 供键盘上下滚动')

  const listener = add.mock.calls.find(({ arguments: args }) => args[0] === 'resize')?.arguments[1]
  assert.equal(typeof listener, 'function')
  wrap.clientHeight = 640
  listener()
  assert.equal(wrap.getAttribute('tabindex'), null)
  mounted.unmount()
  assert.deepEqual(remove.mock.calls.map(({ arguments: args }) => args), [['resize', listener]])
})

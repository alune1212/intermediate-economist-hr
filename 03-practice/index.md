<script setup lang="ts">
import { withBase } from 'vitepress'
import StudyInsights from '../.vitepress/theme/components/StudyInsights.vue'
</script>

# 练习与冲刺

先重做一道错题。能说出为什么排除另外几个选项，再换题检验。

<div class="ehr-hub-grid" role="list" aria-label="练习与复盘入口">
  <article class="ehr-hub-card" role="listitem">
    <div class="ehr-hub-head">
      <p class="ehr-hub-title">
        <a :href="withBase('/03-practice/mistakes/')" class="ehr-hub-link">错题本</a>
      </p>
    </div>
    <p class="ehr-hub-desc">
      自测没拿满分的题会收在这里。连续两次拿满分，且最后一次是在错题本重做，题目就会移出。
    </p>
  </article>

  <article class="ehr-hub-card" role="listitem">
    <div class="ehr-hub-head">
      <p class="ehr-hub-title">
        <a :href="withBase('/03-practice/mock-exams/')" class="ehr-hub-link">模考记录</a>
      </p>
    </div>
    <p class="ehr-hub-desc">
      做完一套真题或模拟卷，填入各题型得分和用时，看看下次该重点练什么。
    </p>
  </article>
</div>

## 这次先练什么

<StudyInsights />

[写周复盘，把想再练的题排到下周](/05-logs/)

::: details 刷题总览（手工记录）

| 日期 | 科目 | 范围/试卷 | 题数 | 正确率/得分 | 备注 |
| --- | --- | --- | --- | --- | --- |
| - | - | - | - | - | - |

:::

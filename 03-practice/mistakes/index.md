<script setup lang="ts">
import MistakeBook from '../../.vitepress/theme/components/MistakeBook.vue'
import ProgressIO from '../../.vitepress/theme/components/ProgressIO.vue'
</script>

# 错题本

章节自测里失分的题会自动记在这个浏览器里。先挑一个考点重做，想想上次漏看了哪个条件。

<MistakeBook />

## 什么情况下会移出错题本？

章节自测和这里的重做都算连对。每题拿满分算答对一次，失分就重新累计。**在这里重做答对，且已连续答对至少两次**，这道题就会移出。

要在笔记里写下错因，可以补完这句话。

> 我看到____就选了____，忘了还得看____。下次遇到这类题，我先____。

<ProgressIO />

<script setup lang="ts">
import MistakeBook from '../../.vitepress/theme/components/MistakeBook.vue'
import ProgressIO from '../../.vitepress/theme/components/ProgressIO.vue'
</script>

# 错题本

章节自测中未得满分的题会**自动收录**到这里，保存在浏览器本地。已收录的题目在章节自测和错题重做中答满分都会累计连对次数，未满分会清零。在错题本重做时答满分，且累计已连续答对至少 2 次，该题会自动移出。

<MistakeBook />

## 手工记录（可选）

在线错题本之外，如果想写更详细的错因分析，可以复制 `templates/mistake-entry.md` 到本目录。错因分类建议：

1. **概念混淆** / **记忆不清** / **审题失误** / **计算错误** / **多选漏选或错选**
2. 标注对应章节，方便回查讲义并补充到速查页

<ProgressIO />

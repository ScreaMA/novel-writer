// 模型配置冒烟测试
// 运行：node scripts/test-models.mjs
import { DEFAULT_MODEL, MODELS, normalizeModel, fetchModels, ApiError } from '../src/api/deepseek.js'

let pass = 0, fail = 0
function check(name, cond) {
  if (cond) { pass++; console.log('  ✅', name) }
  else { fail++; console.log('  ❌', name) }
}

console.log('默认模型：')
check(`默认模型为 v4-flash（实际=${DEFAULT_MODEL}）`, DEFAULT_MODEL === 'deepseek-v4-flash')
check('模型列表含 v4-flash', MODELS.some(m => m.id === 'deepseek-v4-flash'))
check('模型列表含 v4-pro', MODELS.some(m => m.id === 'deepseek-v4-pro'))
check('模型列表不含旧 ID', !MODELS.some(m => m.id === 'deepseek-chat' || m.id === 'deepseek-reasoner'))

console.log('旧模型迁移：')
check('deepseek-chat → v4-flash', normalizeModel('deepseek-chat') === 'deepseek-v4-flash')
check('deepseek-reasoner → v4-pro', normalizeModel('deepseek-reasoner') === 'deepseek-v4-pro')
check('空值 → 默认', normalizeModel('') === 'deepseek-v4-flash')
check('null → 默认', normalizeModel(null) === 'deepseek-v4-flash')
check('新 ID 原样保留', normalizeModel('deepseek-v4-flash') === 'deepseek-v4-flash')

console.log('fetchModels 无 Key 报错：')
try {
  await fetchModels({ apiKey: '' })
  check('应抛出 NO_KEY 错误', false)
} catch (e) {
  check(`抛出 ApiError NO_KEY（实际=${e.code}）`, e instanceof ApiError && e.code === 'NO_KEY')
}

console.log(`\n结果：${pass} 通过，${fail} 失败`)
process.exit(fail > 0 ? 1 : 0)

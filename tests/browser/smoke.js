// Run via ego-browser nodejs < tests/browser/smoke.js from an already connected task space.
const task = await useTaskSpace('SpecDesk 首版本机验收');
const page = task.page('p1');
await page.waitForSelector('text=进行中的 OpenSpec 变更', { timeout: 8000 });
await page.click('role:button[name="◇ 架构与 ADR"]');
await page.waitForSelector('role:button[name*="workbench.md"]', { timeout: 8000 });
await page.click('role:button[name*="workbench.md"]');
await page.waitForSelector('.diagram svg', { timeout: 12000 });
const result = await page.evaluate(() => ({
  table: !!document.querySelector('.markdown table'),
  tasks: document.querySelectorAll('.task-list-item-checkbox').length,
  links: document.querySelectorAll('.markdown a').length,
}));
if (!result.table || result.tasks !== 2 || result.links !== 2) throw Error(JSON.stringify(result));
const initial = await page.evaluate(() => document.documentElement.dataset.theme);
await page.click('role:button[name="切换主题"]');
await page.waitForFunction(theme => document.documentElement.dataset.theme !== theme, initial, { timeout: 5000 });
await page.click('role:button[name="＋ 新建 ADR"]');
await page.fill('input[placeholder="0002-local-design"]', 'specdesk-preview-only');
await page.fill('input[placeholder="架构决策"]', 'Preview only');
await page.click('role:button[name="检查并预览"]');
await page.waitForSelector('role:button[name="确认并执行"]', { timeout: 8000 });
if (!(await page.snapshot()).includes('status: proposed')) throw Error('ADR diff missing');
await page.click('role:button[name="关闭弹窗"]');
await page.click('role:button[name="◫ 总览"]');
await page.waitForSelector('text=进行中的 OpenSpec 变更', { timeout: 8000 });
console.log({ ...result, mermaid: true, themeSwitch: true, adrPreview: true });

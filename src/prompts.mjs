import fs from 'node:fs';
import path from 'node:path';
import {configFile, settingsDir, skillsDir} from './repository.mjs';

const drawing = `优先用图说明架构。模块依赖和数据流用 Mermaid 流程图，关键调用顺序用 Mermaid 时序图；目录结构、页面布局和简单调用链用 ASCII 等宽文本图。总览优先放一张能看清系统边界和主链路的图，太复杂就按主题拆分。每张图用一两句文字说明重点，不为同一内容同时画两种图；更新时对照源码核对模块名称和箭头方向。`;

const maintenance = `请根据本次改动，判断是否需要更新项目的架构文档。

先读当前架构总览。只读本次相关的模块文档和必要源码，不默认遍历架构目录和历史。

以实际代码为准，核对模块职责、依赖、数据流和运行方式。如果这些没有变化，说明「无需更新架构文档」及原因。需要更新时，列出拟修改的文件和段落；总览只写全局变化，模块细节放在对应文档，不把尚未实现的方案写成现状。

${drawing}

日常改动只更新当前架构，不生成历史快照。如果本次是重要架构调整，先提出留档方案；得到确认后，先把修改前的当前架构复制为一份新的历史快照，确认快照保存成功，再原地更新当前架构文档。不要移动或重命名当前文档，不覆盖已有历史快照。如果快照保存失败，先停下并说明原因，不继续更新当前架构。快照用被留档版本的实际版本号；未发版则用日期和里程碑标题。正式发布时也可建议留存对应发布版本的快照。可以简述重要取舍或链接已有设计文档，不另外生成 ADR。

先给出建议和拟修改的文件；需要留档时同时列出快照路径和更新顺序。等我确认后再写入。`;

const initial = `请为当前项目建立第一份架构总览。即使 Git 没有代码差异，也要分析已有系统。

先查看 README、目录结构、依赖和构建配置、启动入口。沿关键调用链按需阅读源码和已有设计资料，复用经核实的内容，跳过依赖、构建产物和无关历史。按实际情况说明项目定位与边界、技术栈、核心模块职责、依赖关系、业务数据流、存储与状态、外部接口、构建及运行方式。标明关键源码路径，不确定之处明确标注。

${drawing}

先列出分析结论和拟创建或修改的文件，等我确认后创建必要目录并写入总览。目标路径：架构目录/overview.md（架构目录默认为 openspec/specdesk/architecture，若项目配置已指定 architectureDir 则用该值）。写入总览后，在项目配置文件中登记 architectureOverview 指向该总览路径。复杂模块按需拆到架构目录的 modules/ 下，用相对链接关联。仅修改架构目录和必要的项目配置，保留其他配置项。核对链接并报告写入路径。首次建立不生成历史快照或 ADR。`;

const organize = `请整理已有架构资料。按需查看当前文档并对照源码，推荐合适的总览入口。若只有模块文档，建议新增总览并以相对链接组织模块。列出拟改路径，等我确认后写入必要内容并设置 architectureOverview。不要移动、重命名已有文件或将历史快照用作当前总览。`;

const repair = `请检查失效的 architectureOverview。核实文件是否缺失、路径是否错误或误指向历史版本。仅从架构目录内的当前 Markdown 文档推荐入口。没有合适文档时，根据实际源码提出重建总览的方案。列出拟改路径，等我确认后修复配置和必要文档。不要覆盖或移动历史快照。`;

const startup = `请先了解项目约定，结合当前任务检查相关文件和已有实现。按项目规则说明计划、需要确认的事项及验证方法。仅在授权范围内执行，完成后列出改动和验证结果。`;

const skillCreate = `请根据我提供的经验，判断应补充已有项目 Skill 还是创建新包。若缺少经验描述，先向我询问。先展示拟改的仓库相对路径和正文，等我确认后再写。新包以 SKILL.md 为入口，文件头包含 name 和 description。核对包内相对链接，保持新包未启用，不修改启用配置，不提交或推送。`;

const skillRepair = `请检查指定的项目 Skill 副本，核对文件头、内容和包内相对链接。入口缺失时先核对版本历史或我提供的来源，不凭空补写。先列出问题、最小修复方案和拟改文件，等我确认后再写。保留原包和启用配置，不提交或推送。`;

const skillAdd = `请把选中的 Skill 添加到当前项目。
1. 先检查所选包及项目共享范围。保留包内相对路径和文件内容，保留来源及未选中的包。
2. 跳过 .DS_Store、._*、.git、.gitignore 等隐藏项、本机工具配置和缓存，报告跳过项。其他隐藏项若属于包内容，先说明。不要跟随或复制符号链接，不执行包内脚本。
3. 目标已存在、ID 冲突或重名时先向我确认，不要覆盖、合并或自行改名。入口 SKILL.md 缺失、文件头异常或内容不可读时先报告。
4. 列出来源、目标和冲突，等我确认后再复制。新 Skill 保持未启用，不修改启用配置，不安装到客户端，不提交或推送。
5. 完成后列出实际写入路径和待解决问题，提示我刷新项目列表。`;

export const defaultGuidance = '请遵守项目已有协作约定。无法读取仓库时，请列出所需的最少材料，等我提供。无法写入时，请给出可应用的文件内容或补丁，并标明未执行的操作。';

export const promptTemplates = {
  startup: {key: 'startup', text: startup},
  skillCreate: {key: 'skillCreate', text: skillCreate},
  skillRepair: {key: 'skillRepair', text: skillRepair},
  skillAdd: {key: 'skillAdd', text: skillAdd},
  create: {key: 'architectureCreate', text: initial},
  organize: {key: 'architectureOrganize', text: organize},
  repair: {key: 'architectureRepair', text: repair},
  maintain: {key: 'architecture', text: maintenance},
};

export function promptContext(w, scenario) {
  const lines = [
    `仓库相对路径：项目配置 ${configFile}，协作规则 AGENTS.md（若存在）。`,
  ];
  if (scenario === 'startup') {
    lines.push(`若存在 ${settingsDir(w)}/skills.yaml，只读取其中已启用且适用于本次任务的 ${skillsDir(w)}/<skill-id>/SKILL.md。`);
  } else if (scenario.startsWith('skill')) {
    lines.push(`项目 Skill 目录：${skillsDir(w)}/，启用配置：${settingsDir(w)}/skills.yaml。`);
  } else {
    const {architectureOverview} = w.config;
    const fresh = scenario === 'create' && !fs.existsSync(path.join(w.root, configFile))
      && !fs.existsSync(path.join(w.root, w.config.architectureDir));
    const directory = fresh ? 'openspec/specdesk/architecture' : w.config.architectureDir;
    lines.push(`架构目录：${directory}/`, `当前配置 architectureOverview：${architectureOverview == null ? '未指定' : JSON.stringify(architectureOverview)}`);
    if (scenario === 'create') {
      if (fresh) lines.push(`首次接入请一并设置 architectureDir: ${directory}。`);
      lines.push(`确认后将总览写入 ${directory}/overview.md，并在 ${configFile} 中登记该路径。`);
    }
  }
  return lines.join('\n');
}

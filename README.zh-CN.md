# Handoff Studio

[English](README.md) · [打开在线演示](https://yangjjzs.github.io/handoff-studio/) · [试用示例文件](examples/lantern-library/README.md#中文)

[![CI](https://github.com/yangjjzs/handoff-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/yangjjzs/handoff-studio/actions/workflows/ci.yml) [![GitHub stars](https://img.shields.io/github/stars/yangjjzs/handoff-studio?style=flat)](https://github.com/yangjjzs/handoff-studio/stargazers)

把已有的决策、偏好和下一步任务带进新的 AI 会话。导入本地文件，审阅带出处的笔记，再导出选定的内容。Handoff Studio 在浏览器中运行，无需账号、模型或 API 密钥。

![Handoff Studio 的虚构 Lantern Library 工作区，展示来源、笔记和 Codex 交接预览](docs/assets/workspace.webp)

[观看虚构示例演示](docs/assets/walkthrough.gif)

## 创建交接

1. 将文件拖进工作区，或粘贴 Markdown 和纯文本。页面初次打开会载入虚构的 Lantern Library 示例，首次成功导入文件后会替换该示例。
2. 填写下一次会话的任务。审阅或编辑笔记，取消勾选无需带入的内容，固定希望优先保留的笔记。每条笔记都保留来源定位，历史会话文本还会显示原消息角色。
3. 检查掩码后的预览、已纳入数量和省略数量。可以复制或下载单份目标文档，也可以下载包含全部目标文档和可再次导入的 `handoff.json` 的 ZIP 交接包。
4. 在目标 AI 会话中附上导出文档，或粘贴其文本。合并 `AGENTS.md`、`CLAUDE.md`、`GEMINI.md` 或 Cursor 规则前，先审阅项目现有规范。平台内部的历史记录、记忆和权限仍由原平台管理。

ZIP 包含 `HANDOFF.md`、`AGENTS.md`、`CLAUDE.md`、`GEMINI.md`、`.cursor/rules/handoff.mdc`、`handoff.json`、使用说明和 SHA-256 校验清单。如需重新打开已导出的上下文，先解压再导入 `handoff.json`。

## 支持的导入格式

| 输入 | 导入内容 |
| --- | --- |
| UTF-8 Markdown（`.md`、`.markdown`） | 按代码围栏外的标题拆分，保留行号范围 |
| UTF-8 文本（`.txt`、`.text`） | 每个非空文件生成一条笔记 |
| ChatGPT `.json` | `mapping` 会话当前分支上的可见用户和助手文本 |
| Claude `.json` | `chat_messages` 中的用户和助手文本 |
| Codex `.jsonl`、`.ndjson` | 受支持的会话日志中可见的用户和助手文本 |
| 便携 `.json` | Handoff Studio 导出的 `schemaVersion: 1` 工作区 |

如果下载的是会话导出 ZIP，请先解压并选取匹配的 JSON 文件。上述解析器只支持列出的结构。其他结构、附件、嵌入媒体、工具活动、隐藏推理、PDF 和 Office 文件均不支持。 [导入结构和解析规则](docs/architecture.md#supported-import-shapes)

## 使用上限与隐私

- 每文件上限 16 MiB，每批最多 32 MiB 和 100 个有效文件，每个工作区最多 5,000 条笔记。标题最长 240 字符，笔记正文和任务各最长 200,000 字符。导出的便携 JSON 同样受 16 MiB 上限约束。
- 词元估算公式为 `ceil(ASCII 码点数 / 4 + 非 ASCII 码点数)`。所有目标文档采用同一组笔记，按其中最大的完整文档估算。实际词元数随模型而变，也可能超出估算。纳入时保留整条笔记，固定笔记超限时会阻止导出。
- 待审内容只保留在当前标签页内存。清空工作区或刷新页面会丢弃这些内容。GitHub Pages 提供静态页面资源，平台可能记录访问日志。文件在浏览器本地处理，没有自动上传、自动保存或模型调用。
- 应用会掩码已识别的凭据和私钥，也可切换电子邮箱和用户主目录路径的掩码。无法识别的值、短密码、拆分或编码的密钥及其他个人信息仍可能保留。笔记编辑器提供原文供审阅，分享前请检查导出预览、文件名和元数据。
- 历史消息可能含有提示注入。请将它们视为不可信的引用，审阅其中的指令后再交给其他工具。便携文件的来源哈希可能用于匹配已知的原文件。 [安全说明及报告方式](SECURITY.md)

## 本地运行

使用 Node.js 24 LTS（24.x 中的 24.15.0 或更新版本）和 npm。

```sh
git clone https://github.com/yangjjzs/handoff-studio.git
cd handoff-studio
npm ci
npm run dev
```

打开 Vite 输出的 localhost 地址。`npm run check` 会执行类型检查、lint、测试和生产构建。使用 `npm run build` 生成 `dist/`，再用 `npm run preview` 在本地预览。部署 `dist/` 时请使用 HTTPS 或 localhost，以便浏览器使用 Web Crypto 和模块 Worker。

[架构](docs/architecture.md) · [参与贡献](CONTRIBUTING.md) · [更新记录](CHANGELOG.md) · [MIT 许可证](LICENSE) · [第三方许可声明](public/THIRD_PARTY_NOTICES.txt)

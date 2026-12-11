# 系统分析规格项目

本项目使用 `@loviusc/sa-spec` 管理需求规格文档，完整规范与补充规则通过 `sa-spec` CLI 动态提供（项目目录中不保留 `skills/` 与 `rules/`）。

- `AGENTS.md`：AI 协作入口与核心规范。
- `project/system-spec.md`：系统概览、锁定语言与规范版本。
- `project/index.md`：需求总索引（可通过 `sa-spec reindex` 重建）。
- `project/REQ-xxx-<name>/`：已归档需求规格目录。

## 常用指令

- `sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`：获取当前工作区上下文与阶段规范
- `sa-spec rules [name|all]`：查询内置补充规则
- `sa-spec templates [name] [--lang <code>]`：读取内置规格模板
- `sa-spec check`：校验项目结构、规范版本、交付物完整性与编号唯一性
- `sa-spec map [--focus <target>] [--puml] [--html]`：查看跨需求关联与 1-hop/2-hop 风险图谱
- `sa-spec pdf <REQ-001|file.md>`：导出规格书 PDF

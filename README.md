# FinTrace 财报研究工作台

[**打开在线演示**](https://meihualu-cc.github.io/fintrace-workbench/) · [核对数据出处](docs/data-sources.md) · [交互验证清单](docs/walkthrough.md)

从一条折线上的变化出发，找到对应的公司和财年，最后回到年报里核对原始数字。FinTrace 收录 Alphabet、Meta、Amazon、Tesla 和 Netflix 的 2018–2025 财年数据。无需注册或 API Key 即可体验。

![财务对比、公司数据表和研究助手](docs/workbench.png)

## 用一个问题试试

**Amazon 的净利润在哪一年超过了 Meta？**

1. 保留默认的三家公司。在「净利润」折线图中找到橙线和绿线最后一次交叉的位置。切换到「历年明细」，对照 2024 和 2025 两列。
2. 点击 Amazon 的 2025 年净利润。抽屉会列出原表金额、单位和页码，选择「打开 SEC 原文」，在 [Amazon 2025 Form 10-K](https://www.sec.gov/Archives/edgar/data/1018724/000101872426000004/amzn-20251231.htm) 第 37 页核对 `Net income` 行。再查看 [Meta 同期报表](https://www.sec.gov/Archives/edgar/data/1326801/000162828026003942/meta-20251231.htm) 第 89 页。
3. 问助手「2025 年谁的净利润增速最快？」点击回答中的序号，比较按金额和按增速排序的差别。更换公司后，旧回答仍按提问时的数据打开引用。

<details>
<summary>查看数据溯源抽屉</summary>

![原始单位、报表行、公式与来源链接](docs/source.png)
</details>

## 交互与实现

| 研究任务 | 实现方式 |
| --- | --- |
| 调整研究范围 | 搜索中文名、英文名或股票代码。日期、公司、指标、图形和同比模式写入链接。星标把当前视图存到本地浏览器。 |
| 查找变化 | ECharts 折线和柱状图共用一套取值函数。点击表头切换指标，悬停公司行高亮对应序列。表格支持排序、显隐列、粘性首列与横向滚动。 |
| 复核结果 | 图表、单元格、回答引用都传递同一结构的证据对象。净利率展示分子和分母，跨申报文件的同比列出两份来源。CSV 保留数据和原文链接。 |
| 处理异常 | 每家公司独立加载、校验和重试。问答流支持取消、中断提示、按原上下文重新生成。可在界面中主动演示两类故障。 |
| 适配小屏 | 移动端优先展示所选指标，助手从顶部独立打开。键盘可通过表格进入同一溯源抽屉，Esc 可关闭对话框。 |

### 数据与模型边界

- 数据来自 15 份 SEC Form 10-K 的财务报表及对照列，保存为 40 条本地历史快照。原始四项为营收、营业利润、合并净利润、经营活动现金流净额。净利率与同比按需计算。数据不会自动更新。
- 金额统一以百万美元保存，界面换算为亿美元。同比以去年绝对值为分母，净利率的同比使用百分点。缺值显示为「—」，零值显示为 0.00。参见[数据复核方法](docs/data-sources.md)。
- **本地演示**使用规则识别公司、时间、指标和对比意图，按数据计算并分段显示。适合排序、趋势和同比问题。默认摘要由同一引擎生成。
- **Ollama** 模式调用本机模型，逐帧解码 NDJSON。模型只接收本次问题和当前范围的证据表，页面只为有效的证据编号生成按钮。模型仍可能引用不当，建议逐项复核。历史问题仅保留在当前页面。
- 这是一个前端作品，未提供实时行情、云端账户或投资建议。外部年报链接使用浏览器文本片段辅助查找，同一数字可能多次出现，应同时核对报表名、页码和年份。

## 本地运行

推荐 Node.js 24 和 npm。使用仓库锁文件安装依赖。

```bash
npm ci
npm run dev
```

可选的模型模式需要先在自己的电脑上启动 Ollama，并安装 `qwen3:4b`。在本地运行工作台，点击输入框下方的「本地演示」切换到 Ollama。本机服务地址固定为 `http://127.0.0.1:11434/api/chat`。浏览器来源限制可能阻止来自公网演示页的请求。

### 验证

```bash
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

已安装 Chrome 时，也可以直接运行 `CHROME_CHANNEL=chrome npm run test:e2e`。单元测试使用模拟流检查 Ollama 接口，无需下载模型。浏览器测试覆盖切换范围、下载、证据一致性、部分失败、回答中断和手机布局。

### 代码入口

- [finance.ts](src/finance.ts) 定义财务口径、数据验证、分享链接和导出逻辑。
- [useFilings.ts](src/useFilings.ts) 管理分公司请求、超时、取消和重试。
- [Chart.tsx](src/components/Chart.tsx)、[ComparisonTable.tsx](src/components/ComparisonTable.tsx) 和 [Source.tsx](src/components/Source.tsx) 负责多视图联动与核对。
- [research.ts](src/research.ts)、[ollama.ts](src/ollama.ts) 和 [Assistant.tsx](src/components/Assistant.tsx) 分别负责证据选择、模型通信和对话状态。

生产构建输出到 `dist/`，采用相对资源路径。GitHub Pages 通过 `gh-pages` 分支发布构建产物，源代码保留在 `main`。

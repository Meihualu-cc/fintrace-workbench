# 财报数据与复核方法

[`public/data`](../public/data) 保存 5 家公司的 40 条合并财报记录，覆盖 2018–2025 年，各财年均于 12 月 31 日结束。每条记录指向美国证券交易委员会（SEC）EDGAR 存档中的 Form 10-K 年报。数据是固定快照，后续更正或重述需要人工复核并更新。

## 从记录查回年报

`year` 是金额所属财年，`url` 是原始申报文件，`section` 标明该年报的报告年度、报表名称和印刷页码。一份年报通常同时列出三个财年，复核时请按表头年份选列。下表中的链接标明**报告年度（利润表页 / 现金流量表页）**。

| 公司及本地文件 | 2019 或 2020 年报 | 2022 年报 | 2025 年报 |
| --- | --- | --- | --- |
| [Alphabet · GOOGL](../public/data/GOOGL.json) | [2019（51 / 54）](https://www.sec.gov/Archives/edgar/data/1652044/000165204420000008/goog10-k2019.htm) | [2022（48 / 51）](https://www.sec.gov/Archives/edgar/data/1652044/000165204423000016/goog-20221231.htm) | [2025（49 / 52）](https://www.sec.gov/Archives/edgar/data/1652044/000165204426000018/goog-20251231.htm) |
| [Meta · META](../public/data/META.json) | [2019（74 / 77）](https://www.sec.gov/Archives/edgar/data/1326801/000132680120000013/fb-12312019x10k.htm) | [2022（86 / 89）](https://www.sec.gov/Archives/edgar/data/1326801/000132680123000013/meta-20221231.htm) | [2025（89 / 92）](https://www.sec.gov/Archives/edgar/data/1326801/000162828026003942/meta-20251231.htm) |
| [Amazon · AMZN](../public/data/AMZN.json) | [2020（39 / 38）](https://www.sec.gov/Archives/edgar/data/1018724/000101872421000004/amzn-20201231.htm) | [2022（37 / 36）](https://www.sec.gov/Archives/edgar/data/1018724/000101872423000004/amzn-20221231.htm) | [2025（37 / 36）](https://www.sec.gov/Archives/edgar/data/1018724/000101872426000004/amzn-20251231.htm) |
| [Tesla · TSLA](../public/data/TSLA.json) | [2020（55 / 58）](https://www.sec.gov/Archives/edgar/data/1318605/000156459021004599/tsla-10k_20201231.htm) | [2022（49 / 52）](https://www.sec.gov/Archives/edgar/data/1318605/000095017023001409/tsla-20221231.htm) | [2025（50 / 53）](https://www.sec.gov/Archives/edgar/data/1318605/000162828026003952/tsla-20251231.htm) |
| [Netflix · NFLX](../public/data/NFLX.json) | [2020（42 / 44）](https://www.sec.gov/Archives/edgar/data/1065280/000106528021000040/nflx-20201231.htm) | [2022（38 / 40）](https://www.sec.gov/Archives/edgar/data/1065280/000106528023000035/nflx-20221231.htm) | [2025（39 / 41）](https://www.sec.gov/Archives/edgar/data/1065280/000106528026000034/nflx-20251231.htm) |

例如，查 Netflix 2018 年经营现金流时，打开 2020 年报第 44 页，在经营活动小计行找到 2018 列。原表的 `(2,680,479)` 以千美元计，括号表示负数，换算后对应 `cash = -2680.479` 百万美元。

## 字段与计量单位

Alphabet 和 Meta 的利润表名为 Consolidated Statements of Income，其余三家使用 Consolidated Statements of Operations。现金流量表均为 Consolidated Statements of Cash Flows。

| 字段 | 含义 | 原表定位 |
| --- | --- | --- |
| `revenue` | 营业收入 | 利润表 Revenue、Revenues 或 Total revenues，Amazon 取 Total net sales |
| `operating` | 营业利润 | 利润表 Income from operations 或 Operating income，亏损保留负号 |
| `net` | 合并净利润 | 利润表 Net income 或 Net income (loss)，含非控股权益损益 |
| `cash` | 经营活动产生的现金流量净额 | 现金流量表经营活动小计 Net cash provided by (used in) operating activities 或同义行 |

四个金额字段统一为**百万美元**。Netflix 原表以千美元计，除以 1,000 后保留至多三位小数。其余四家公司原表以百万美元计，沿用披露的整数。净利率由同年 `net ÷ revenue × 100%` 计算。

## 跨期比较的边界

- **合并范围**。Tesla 2020 年报第 55 页列出合并净利润 862 百万美元，归属于普通股股东的净利润为 721 百万美元。本数据集取前者。Meta 的早期年度沿用 Facebook 名下的年报。
- **信息时点**。历史金额可来自后续年报的比较列，其中可能包含重分类或追溯调整。快照未保留原始披露时间，不能直接用于要求还原当时可见信息的回测。
- **变化幅度**。金额同比按 `(本年 − 上年) ÷ |上年| × 100%` 计算。上年亏损时需结合两年金额判断扭亏或亏损扩大。上年为零或缺失时无有效增长率。净利率同比使用百分点差。
- **业务差异**。金额以各年名义美元计，未剔除并购、汇率、通胀或一次性损益。四项合计数只支持描述变化，解释成因还需查看附注和管理层讨论。

修改快照后运行 `npm test -- tests/filings.test.ts`。测试离线检查年份、SEC 公司标识、报告年度、页码格式、金额精度和部分易混淆的样本值。新增数据仍需逐项核对原文。

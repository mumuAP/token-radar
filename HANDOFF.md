# SIGNAL 交接

> 历史档案，不是当前运行指南。下文桌面路径、旧公式、参照占位值和旧提交结论均保留作历史记录。当前仓库在 Documents/make.fun-token-radar/token-radar，kit 位于相邻目录；以 README.md 和 UPGRADE.md 的最新说明为准。当前真实 Chrome 集成验收入口为 `node main.ts` 后执行 `node tests/chrome.mjs`。

## 当前版本：候选资格重排（此前提交号与方法记录均为历史）

src/score.ts 的 eligibility 先执行代币字段（含 mcap=0）、CEX/桥、WBTC 硬排除，再以官方 watchlist 解决协议与包装/质押资产的歧义；名单不能覆盖硬条件。其余扩展记录按官方类别、名称和版本规则筛选。候选保留原估值公式及原同类校准池；参照记录统一为整数1，仅排序占位，不是美元估值，low/high 为 null。

实际结果：758行，193候选、565参照；40/40 watchlist 全在候选前段，最低名次1、最高63，前40中29个。没有提升 watchlist 估值。saturn/reti-pooling/b14g 为候选；wbtc、binance-staked-eth、usdt0 为参照。完整 board 因资格变化有意不同；合格协议公式值与旧版一致。

页面表格、筛选、详情、说明和 data.js 已同步。三张截图全部重新用 Chrome 拍摄并逐张检查：1440×1000，约96/147/98 KB，文字与布局正常。默认 node main.ts、两次输出逐字节一致、独立临时目录运行、规范 dossier、全快照独立核算、资格反例和 UI 测试均通过。vendor 与 kit 未修改。父会话负责重新 bundle/check；本轮不声明官方作者比例，未猜测新 SHA。以实际 git rev-parse HEAD 获取本轮提交，勿用下方历史提交号提交新版。

最终源码 commit SHA：e6c147116baa5bc0fef05f2d394e361d4aee5e09。后续文档提交不改变源码。

仓库：C:\Users\NickL_0tlgg0g\Desktop\token-radar
官方 kit：C:\Users\NickL_0tlgg0g\Desktop\token-radar-01-kit

完成：独立 main.ts 与离线 dashboard；758 行、40/40 watchlist；搜索、分类筛选、排序、逐协议详情；3 张真实 Chrome 截图。模型采用 TVL × 同类已记录市值/TVL 中位数 × 有界增长 × 跟踪成熟度，少于五个同类样本退回全局中位数。不是 FDV、发币预测或预期奖励。

截图路径：screenshots/1-overview.png、2-detail.png、3-filtered.png。均 1440×1000，约 96/151/98 KB，低于上限；未人为膨胀到建议的 300 KB。自查后给扩展筛选增加包装、质押和跨链资产提示并重新截图。

验证：node verify.mjs 通过。out-a 和 out-b 全部文件逐字节相同；758 个唯一合法 slug、连续 rank、估值降序、全部步骤长度、40/40 覆盖、截图尺寸/数量/字节、buildDossier 字节一致、离线源码小于 64 KiB 均通过。可直接打开 out-a/dashboard/index.html。快照没有提交。

官方 check 已执行 MAKEFUN_OFFLINE=1 + --worktree，结果 check-result.json。唯一 failed 为 transcripts_present；README 三徽章、MIT、入口和仓库规模通过。没有会话导出或补写提示。官方 check 不是评分器；服务器评分、账号归属、GitHub About、远端 commit 与记录资格尚未验证。没有 push、上传、签名或 submit。

限制：耕作计划是有预算和时间的条件式类别研究计划，未验证各协议当前页面与资格；扩展的无 token 记录不代表都是发币候选。GitHub About 尚未修改。提交身份使用仓库账号 mumuAP 和 GitHub noreply 地址，仅作为单次 git 参数，未修改全局配置。

## 本地复核（可直接运行）

```powershell
Set-Location 'C:\Users\NickL_0tlgg0g\Desktop\token-radar'
node main.ts --input ..\token-radar-01-kit\input\snapshot.json --output out-a
node main.ts --input ..\token-radar-01-kit\input\snapshot.json --output out-b
node verify.mjs
```

## 只能由人决定的后续操作

先解决记录资格与允许披露范围。当前没有 transcripts.tar.gz，不能认为已经具备参赛资格；不要伪造或补写记录。以下不会由本会话执行。只有获得合规会话包并自行决定上传后才执行：

```powershell
Set-Location 'C:\Users\NickL_0tlgg0g\Desktop\token-radar'
gh repo edit mumuAP/token-radar --homepage 'https://make.fun/bounty/token-radar-01' --add-topic makefun
git push origin main
Set-Location 'C:\Users\NickL_0tlgg0g\Desktop\token-radar-01-kit'
node cli\makefun.mjs check --kit . --repo 'C:\Users\NickL_0tlgg0g\Desktop\token-radar' --transcripts 'C:\Users\NickL_0tlgg0g\Desktop\transcripts.tar.gz'
node cli\makefun.mjs submit --competition token-radar-01 --repo-url https://github.com/mumuAP/token-radar --commit e6c147116baa5bc0fef05f2d394e361d4aee5e09 --title 'SIGNAL — Token launch radar' --bundle 'C:\Users\NickL_0tlgg0g\Desktop\transcripts.tar.gz'
```

submit 使用人工已配置的账号/签名设置；没有探查或猜测密钥路径，也不要新建钱包。截止 2026-12-14 18:00 新加坡时间。若要提交包含此 HANDOFF 的提交，可由人将 --commit 换为 git rev-parse HEAD 的结果。

## 2026-12-10 可维护性重构验证

后续真实编辑：通过 apply_patch 新增 tests/regression.mjs，并拆分 dashboard 的模式判断、筛选、排序及行事件处理。node verify.mjs 现在运行原九组检查和八组新增回归。新增覆盖包括真实快照独立估值/排名/分组核算、评分边界与同类回退表、实际页面事件的 VM DOM 测试、恶意输入转义、隔离子进程两次运行、完整文件集合和 SHA256 比较、变更快照后的源文件不变。所有测试通过；默认入口可用，board 与旧版逐字节相同。VM DOM 测试不宣称覆盖浏览器布局。此次未修改 vendor 或 kit，未运行 bundle/check，作者归因比例待父会话官方复核。

新增 src/score.ts，将校验、上中位数、同类/全局回退、有界增长、跟踪天数和成熟度拆成真实可测试函数。verify.mjs 扩展为九组测试，覆盖逐行必备字段、slug、rank、正整数值与上限、恰四步、watchlist、坏输入和数值边界。

旧 board 与新版逐字节相同；两次完整输出逐字节相同；dossier 与官方库重建相同。页面源码改成多行，详情视图在 Chrome 重渲染的 PNG SHA256 与旧截图完全一致（7ae536ffdd735506e03993999f0d70e857028ea674682af2f412e73e64c879d5）。默认 node main.ts 已验证生成 output，官方路径和显式参数保留。

vendor 已从原 kit 重新逐字节复制，验证无 CRLF，文件 blob 为 abc704787a63889677c6a58ba21e5f01417f6458；通过 .gitattributes -text 防止 Git 换行转换。未改 kit。未重新 bundle 或官方 check；由父会话随后处理作者比例，不以新增行数声称比例通过。未执行任何远端写操作。

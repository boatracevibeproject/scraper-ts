# BVP Scraper for TypeScript

[![test](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/test.yml/badge.svg)](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/test.yml)
[![lint](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/lint.yml/badge.svg)](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/lint.yml)
[![audit](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/audit.yml/badge.svg)](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/audit.yml)
[![smoke](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/smoke.yml/badge.svg)](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/smoke.yml)
[![keepalive](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/keepalive.yml/badge.svg)](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/keepalive.yml)
[![dependabot-updates](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/dependabot/dependabot-updates/badge.svg)](https://github.com/boatracevibeproject/scraper-ts/actions/workflows/dependabot/dependabot-updates)

ボートレースの公式サイトから出走表、直前情報、オッズ、結果をスクレイピングするための TypeScript ライブラリです。PHP 版の [bvp/scraper](https://github.com/boatracevibeproject/scraper) 13 を移植したもので、**同じページからは同じキー・同じ値を返し**、保存したページもそのまま共有できます。

- **型付きのレスポンス**: 返す値のすべてのキーに型が付いています。
- **取得したページの保存と解析し直し**: 確定済みの過去日のページは取得した HTML をそのまま保存し、解析は保存したページから毎回やり直します。返す形が変わっても、同じ日付を取り直す必要がありません。
- **インスタンス単位の並行実行**: レート制御と保存先はインスタンスごとに持つため、プロキシやワーカーごとに複数の `Scraper` を同じプロセスで動かしても干渉しません。

## 📦 Requirements

- Node.js 22.12 以降

ES Modules で書かれています。CommonJS からも `require()` で読み込めます。

## 💾 Installation

npm にはまだ公開していません。GitHub から直接インストールします。npm 12 以降は GitHub からの取得を既定で拒否するため、先に、使う側のプロジェクトの `.npmrc` で許可してください。

```ini
allow-git=root
```

```bash
npm install github:boatracevibeproject/scraper-ts
```

`root` は、プロジェクトの `package.json` に直接書いたものだけを許可する設定です。

## ⚡ Usage

### 基本的な使い方

```ts
import { Scraper } from '@boatracevibeproject/scraper';

const scraper = new Scraper();

// 2025-01-01、大村（24）、1R
const program = await scraper.scrapeProgram('2025-01-01', 24, 1); // 出走表
const preview = await scraper.scrapePreview('2025-01-01', 24, 1); // 直前情報
const odds = await scraper.scrapeOdds('2025-01-01', 24, 1); // オッズ
const result = await scraper.scrapeResult('2025-01-01', 24, 1); // 結果

console.log(program.racers[1].name, result.racers[1].place_number);
```

| メソッド                                                                                                                  | 説明                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `scrapeProgram(date, stadiumNumber, raceNumber, options?)`                                                                | 出走表                                                                                           |
| `scrapePreview(…)`                                                                                                        | 直前情報                                                                                         |
| `scrapeResult(…)`                                                                                                         | 結果                                                                                             |
| `scrapeOdds(…)`                                                                                                           | 全オッズ（7 種、5 ページ）                                                                       |
| `scrapeSingle(…)`                                                                                                         | 単勝・複勝                                                                                       |
| `scrapePair(…)`                                                                                                           | 2連単・2連複・拡連複（2 ページ）                                                                 |
| `scrapeTriple(…)`                                                                                                         | 3連単・3連複（2 ページ）                                                                         |
| `scrapeWin` / `scrapePlace` / `scrapeExacta` / `scrapeQuinella` / `scrapeQuinellaPlace` / `scrapeTrifecta` / `scrapeTrio` | 賭式ごとのオッズ。単勝と複勝、2連単と2連複は同じページにあるため、どちらを呼んでも両方を返します |
| `scrapeStadium(date, options?)`                                                                                           | 開催中の場（`{ 24: '大村', … }`）                                                                |

`stadiumNumber` は 1〜24、`raceNumber` は 1〜12 です。範囲外なら `RangeError` になります。

### 日付の指定

| 渡すもの                                                                                      | 解釈                                                                   |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `'2025-01-01'` / `'2025/01/01'` / `'20250101'`                                                | その日                                                                 |
| `'today'` / `'yesterday'` / `'tomorrow'`                                                      | 日本時間での今日・昨日・明日。プロセスのタイムゾーンには左右されません |
| `Date`                                                                                        | その瞬間の日本時間での日付                                             |
| `year` / `month` / `day` を持つオブジェクト（`Temporal.PlainDate`、Luxon の `DateTime` など） | そのオブジェクトが指す日付                                             |

存在しない日付や、これ以外の文字列は `RangeError` になります。

### 一括取得

```ts
import { BatchScraper, Scraper } from '@boatracevibeproject/scraper';

// レート制御・保存先を共有したい場合は既存の Scraper を渡す（省略時は内部で作る）
const batchScraper = new BatchScraper(new Scraper());

// その日開催している全場・全レース
const all = await batchScraper.scrapeResult('2025-01-01');

// 場とレースを絞り込む
const some = await batchScraper.scrapeResult('2025-01-01', {
  stadiumNumbers: [24],
  raceNumbers: [1, 2, 3],
});

console.log(all[24]?.[12], some[24]?.[1]);
```

メソッド名は `scrapeStadium` を除いて `Scraper` と同じで、結果は `[場][レース]` で引けます。開催していない場は飛ばします。

既定では、再試行を使い切ったレースが 1 つでもあると、そこで全体が失敗します。`onError` を渡すと、失敗したレースだけを結果から外して続けます。

```ts
import { BatchScraper } from '@boatracevibeproject/scraper';

const results = await new BatchScraper().scrapeResult('2025-01-01', {
  onError: (error, stadiumNumber, raceNumber) => {
    console.warn(`${stadiumNumber} 場 ${raceNumber}R を飛ばします`, error);
  },
});
```

開催場の一覧が取れなかったときは、走査するレースが決まらないため、`onError` があっても失敗します。

### レスポンス形式

ページから読んだ文字列（`{field}_source`）と、変換済みの値（`{field}`）を並べて返します。キーは PHP 版と同じスネークケースです。

```ts
import { Scraper } from '@boatracevibeproject/scraper';

const result = await new Scraper().scrapeResult('2017-03-31', 24, 1);

result.weather_number_source; // '雨'
result.weather_number; // 3
result.racers[1].name; // '中辻 博訓'
result.payouts.trifecta; // [{ combination: '1-2-3', amount: 1230, label: null }] のような配列
```

- **読めなかった値は `null` です。** 数値の欄に `-` などが入っているときも `0` にはしません。元の表記は `_source` に残ります。
- **`racers` は必ず 1〜6 号艇すべてを含みます。** ページに載っていない艇は値が `null` になります。
- **`payouts` は 7 賭式すべてを必ず含みます。** 特払・不成立のときは `combination` が `null` になり、`label` に公式サイトの表記が入ります。金額だけが読めなかった行は、`amount` を `null` にして残します。
- **`refunds` は返還艇の番号です。** 無ければ空の配列です。
- **`parts`（部品交換）は、交換が無ければ空の配列、直前情報が未掲載なら `null` です。** 数量が印字されない部品は `quantity` が `null` になります。

番号と名前の対応は `STADIUMS`、`WEATHERS`、`WIND_DIRECTIONS`、`PLACES`、`TECHNIQUES`、`GRADES`、`RANKS`、`PREFECTURES`、`PARTS` にあります。

```ts
import { STADIUMS } from '@boatracevibeproject/scraper';

STADIUMS.find(({ number }) => number === 24)?.name; // '大村'
```

#### 水面気象がいつの計測か

直前情報の水面気象は、値だけを見てもいつのものか分かりません。`weather_as_of_source` にページの見出しが入り、形は次の 2 つです。

| 見出し      | 入るキー                        | 意味                                                                     |
| ----------- | ------------------------------- | ------------------------------------------------------------------------ |
| `11R時点`   | `weather_as_of_race_number: 11` | そのレースが走った時点の値。1 つ前のレースが走ると、その値で固定されます |
| `18:04現在` | `weather_as_of_time: '18:04'`   | 現在の値。1R はその日の間ずっとこの形で、確定しません                    |

保持され続ける値かどうかは、`weather_as_of_race_number === raceNumber - 1` で判定してください。

### 取得したページの保存

過去日（日本時間で今日より前）のページは、レスポンスの本文をそのまま gzip で保存します。2 回目以降は保存したページから解析するため、サイトへ取りに行かず、待ち時間もありません。当日と未来日のページは保存しません。メンテナンス画面や、HTTP 200 以外のレスポンスも保存しません。

```ts
import { FilesystemPageArchive, Scraper } from '@boatracevibeproject/scraper';

const scraper = new Scraper({
  archive: new FilesystemPageArchive('/path/to/archive'),
  logger: console,
});
```

```
{root}/{YYYY}/{MM}/{DD}/index.html.gz                          開催場の一覧
{root}/{YYYY}/{MM}/{DD}/{場 2 桁}/{レース 2 桁}/{page}.html.gz  レースごとのページ
```

PHP 版と同じ並べ方なので、同じディレクトリを両方から使えます。1 ページは gzip 後でおよそ 10KB です。

- `archive` を省略すると、一時ディレクトリの下に、本人だけが読み書きできるフォルダを作って保存します。**一時ディレクトリは消えることがあるので、残したい場合は場所を指定してください。**
- 保存したくない場合は `new NullPageArchive()` を渡します。
- S3 やデータベースなどに置く場合は `PageArchive` を、保存する条件を変える場合は `ArchivePolicy` を実装します。`PageArchive` の失敗は `PageArchiveError` で知らせてください。
- 保存先に読み書きできなくても、取得した結果は返します。警告は `logger` にだけ出ます。

公式サイトで確定済みのレースが修正されたときや、中身の欠けたページを保存してしまったときは、`forceRefresh` で取り直して上書きします。

```ts
import { Scraper } from '@boatracevibeproject/scraper';

await new Scraper().scrapeResult('2017-03-31', 24, 1, { forceRefresh: true });
```

### アクセスの間隔と再試行

既定では、リクエストの間隔を 1 秒以上空けます。`Promise.all()` で同時に呼んでも、同じインスタンスなら 1 件ずつ順に送ります。1 秒より短くはできません。

取得に失敗したページは、3 秒おきに合計 3 回まで試します。それでも取れなければ `PageFetchError` になります。オッズのように複数のページを読む場合も、取れたページは取り直しません。

```ts
import { RetryPolicy, Scraper, ThrottleRateLimiter } from '@boatracevibeproject/scraper';

const scraper = new Scraper({
  rateLimiter: new ThrottleRateLimiter(3000), // 3 秒間隔
  retryPolicy: new RetryPolicy({ maxAttempts: 5, retryDelayMs: 10_000 }),
});
```

### HTTP クライアント

既定の `BrowserHttpClient` は、デスクトップ版 Chrome と同じヘッダを送ります。boatrace.jp は、ブラウザらしくないリクエストや古い Chrome からのリクエストを、拒否せずに 8〜10 秒待たせてから返すためです。名乗る Chrome のバージョンは、リリース周期に合わせて日付から決めます（`chromeMajorVersion()`）。

1 回のリクエストは 30 秒で打ち切ります。タイムアウト、ヘッダ、プロキシ用の `https.Agent` は変えられます。

```ts
import { Agent } from 'node:https';
import { BrowserHttpClient, Scraper } from '@boatracevibeproject/scraper';

const scraper = new Scraper({
  httpClient: new BrowserHttpClient({
    timeoutMs: 15_000,
    headers: { 'Accept-Language': 'ja' },
    agent: new Agent({ keepAlive: true, maxSockets: 1 }),
  }),
});
```

別の HTTP クライアントを使う場合は `HttpClient` を実装します。Node.js の `fetch()` は `Sec-Fetch-Mode` を `cors` に書き換えるので注意してください。

## 🔁 PHP 版との違い

返す値とページの保存形式は同じです。使い方は次の点が異なります。

- すべてのメソッドが `Promise` を返します。
- `forceRefresh`、`onError`、一括取得の場とレースは、位置引数ではなくオプションで渡します。
- 間隔や待ち時間の単位は、秒ではなくミリ秒です。
- 日付の文字列は、上の表にある形だけを受け付けます。
- 締切時刻が時刻として読めないとき、例外にせず `closed_at` を `null` にします。

## 🛠 Development

```bash
npm install
npm test           # 保存済みのページを使うテスト
npm run test:smoke # 実際の boatrace.jp に取りに行くテスト
npm run typecheck
npm run lint       # 直すときは npm run lint:fix
```

`test/fixtures` は公式サイトから取得したページ、`test/expected` はそれを PHP 版（13）に解析させた結果です。`main` への変更は署名付きのコミットでプルリクエストにし、CI が通ったものだけをマージできます。

## ⚠️ Notes

- **公式サイトの構造が変わると、正しく取得できなくなる可能性があります。** 毎日 1 回、CI が実際のサイトで確かめています。
- 利用時は対象サイトの利用規約を遵守してください。

## 📄 License

BVP Scraper for TypeScript は [MIT license](LICENSE) の元で公開されています。

# TripMate 開発エージェントへの指示書

このリポジトリで作業するAIエージェント（Claude など）は、作業の前にこのファイルを読み、ここに書かれたルールを守ってください。

## TripMate とは

**ChatGPTで考えた旅を、予約から当日まで迷わず進めるアプリ。**

- 一番の価値：「どこまで決まって、どれが返信待ちで、次に何をやるか」が、開けばすぐわかること。
  ホテルやツアー会社の返信を待つうちに会話に埋もれて「どこまで決まってたっけ？」となる手間をなくす。
- 二番目の価値：予約が決まるたびにカレンダーが確定の時刻で埋まっていく気持ちよさ。
- 旅行案そのものの質は ChatGPT に任せる。TripMate は「考える」より「進める・管理する」を磨く。

改善を選ぶときは、この価値に効くかどうかで優先順位を決めてください。機能を増やすより、迷わず使えることを優先します。

## 使う人

- 主な利用者は、開発者の友人（ITに詳しくない人も含む）。多くはスマホのブラウザで使う。
- 画面の言葉はすべて日本語。専門用語（JSON、localStorage、API など）は画面に出さない。

## 守るルール（例外なし）

1. **サーバーを使わない。** GitHub Pages で配信する静的サイトのまま。ビルド工程も入れない（素の HTML / CSS / JavaScript）。
2. **個人の情報を外に送らない。** 旅行の記録はブラウザの localStorage にだけ保存する。
   外部への通信は、カレンダーの写真のために名所・都市の名前を Wikipedia / Wikimedia Commons に送るものだけ（利用者がオフにできる）。新しい外部通信を足す場合は、作業を止めて Issue で開発者に確認する。
3. **APIキーやパスワードをリポジトリに書かない。**
4. **`main` に直接 push しない。** `main` はそのまま公開サイトになる。必ずブランチを切り、プルリクエストを出して、開発者の確認を待つ。
5. **保存データの形を壊さない。** 既存の localStorage のキー（`tripmate:trip:` `tripmate:todo:` `tripmate:flights:` など）を変える場合は、旧データを読み替える処理を入れる。友人の旅行が消えないこと。
6. **1つのプルリクエストは1つの Issue だけ。** 関係ない修正や整理を混ぜない。

## ファイルの場所

- `docs/` … アプリ本体（公開されるサイト）
  - `index.html` / `home.js` … 旅行一覧（トップ）
  - `create.html` / `create.js` / `paste-planner.js` / `chat-handoff.js` … 旅行の作成（希望 → ChatGPT への依頼文 → 返答の貼り付け → 修正）
  - `revise.js` … 旅行案の修正（「〇〇したい」 → ChatGPT の2〜3案 → 選ぶ）
  - `schedule.html` / `schedule.js` / `visual-guide.js` / `photo-match.js` … カレンダー
  - `todo.html` / `todo-ui.js` … 予約TODO（未着手・返信待ち・決定）と状況のまとめ
  - `flights.js` … 予約確認メールからの便の読み取り
  - `trips.js` … 旅行の保存・TODO の自動作成
  - `feedback.html` … 感想を送る画面
- `tests/` … 動作確認
- 画面に出していない古い機能（`cases.*` `notes.html` `device-*` `route-ui.js` の端末内AI など）は残してあるが、友人テスト版では使っていない。触る必要がなければ触らない。

## 作業の進め方

1. Issue を読み、何に困っているのか（症状）と、どうなってほしいのか（期待）を確かめる。わからなければ、作業せずに Issue へ質問を書く。
2. ブランチを作る（例：`fix/12-todo-button-size`）。
3. 直す。スマホの幅（400px 前後）で使いやすいかを必ず考える。押す場所は指で押せる大きさ（44px 前後）にする。
4. テストを足す・直す。直した症状が再発したら落ちるテストにする。
5. すべてのテストを通す（下記）。
6. プルリクエストを出す。本文に次を書く：
   - どの Issue を直したか（`Closes #番号`）
   - 何を変えたか（利用者にとっての変化を日本語で）
   - どう確かめたか（通したテスト、スマホ幅での確認）
   - 開発者に判断してほしいこと（あれば）

## テストの回し方

```sh
node tests/smoke.cjs               # 速い確認（画面なし）
node tests/friend-flow.cjs         # 作成 → ChatGPT → 反映 → TODO → カレンダーの一本道
node tests/trips-flow.cjs          # 複数の旅行の管理
node tests/chat-flow.cjs           # ChatGPT の返答の取り込み
node tests/revise-flow.cjs         # 「〇〇したい」から修正案を選ぶ
node tests/photo-flow.cjs          # カレンダーの写真
node tests/feedback-flow.cjs       # 感想を送る
node tests/mobile-flow.cjs          # スマホ幅でのボタンの大きさ・はみ出し
```

画面のテストには Playwright（Chromium）が必要（`npm i -g playwright && npx playwright install chromium`）。外部への通信はテストの中で模擬応答に置き換えている。

## 判断に迷ったら

- 価値（迷わず進められる）に効かない変更は、やらずに Issue で提案だけする。
- 大きな画面の作り替え、保存データの形の変更、外部通信の追加は、開発者の確認を取ってから。

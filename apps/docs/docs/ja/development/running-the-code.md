# コードの実行

すべてのコードは1つのリポジトリ [findadoc-monorepo](https://github.com/ourjapanlife/findadoc-monorepo) にあります。[Turborepo](https://turborepo.com/)で動かすpnpmワークスペースです。ルートで一度インストールし、すべてのタスクをルートから実行します。

## 前提条件

- **Node.js** 24.22.0（`.nvmrc`で固定。[nvm](https://github.com/nvm-sh/nvm)または[fnm](https://github.com/Schniz/fnm)を推奨）
- **pnpm** 10.27.0（[Corepack](https://nodejs.org/api/corepack.html)経由）
- **Docker**（APIのローカルPostgresデータベースにのみ必要）
- **Python** 3.10以上（このドキュメントサイトにのみ必要）

**推奨IDEプラグイン**（VS Code）：

- [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint)
- [Vue Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar)
- [Tailwind CSS IntelliSense](https://marketplace.visualstudio.com/items?itemName=bradlc.vscode-tailwindcss)

## クローンとインストール

`nvm use`でNodeを切り替えます。`pnpm`や`turbo`を実行する前に、そのNodeでpnpmを有効化してください。Windowsではこの手順が必須です。

```bash
git clone https://github.com/ourjapanlife/findadoc-monorepo.git
cd findadoc-monorepo
nvm use
corepack enable
corepack prepare pnpm@10.27.0 --activate
pnpm install
```

`pnpm install`はHuskyも設定し、プッシュ前に `pnpm exec turbo lint typecheck` が実行されます。

リポジトリがOneDrive内にある場合、pnpmのファイルリンクが失敗することがあります。その場合はコピーでインストールしてください：

```bash
pnpm install --config.package-import-method=copy
```

## すべてを起動する

```bash
pnpm dev
```

ウェブサイト、ローカルデータベースに接続したGraphQL API、MCPサーバーが起動します。その他の起動方法：

| コマンド | 起動するもの |
|---------|----------------|
| `pnpm dev` | サイト、ローカルAPI、MCPサーバー |
| `pnpm dev:web` | サイトとローカルAPI（MCPサーバーなし） |
| `pnpm dev:seeded` | ローカルデータベースをリセット・シードしてから、サイトとAPI |
| `pnpm dev:server` | ローカルAPIのみ |
| `pnpm dev:admin` | 管理アプリとローカルAPI（[管理アプリ](admin-app.md)） |
| `pnpm dev:mcp` | STDIOのMCPサーバー |
| `pnpm dev:mcp:http` | Streamable HTTPのMCPサーバー |

サイトは `http://localhost:3000`、APIは `http://127.0.0.1:4000` で動きます。ローカルのサイトは常にローカルAPIを使います。本番APIは `localhost` と `127.0.0.1` のオリジンを拒否します（`apps/server/src/apiCors.ts`）。

## ウェブサイト（`apps/web`）

### ログイン

サイトには誰もログインしません。モデレーションは管理アプリ（`pnpm dev:admin`、[管理アプリ](admin-app.md)）、クリニックのダッシュボードはクリニックアプリ（`pnpm dev:clinics`、[クリニックアプリ](clinics-app.md)）にあります。テスト用の認証情報はSlackでコアメンテナーにお問い合わせください。

### クリニックの独自ページ

独自ページを持つクリニックは `clinic_sites` の1行で、種データは `apps/server/scripts/seed/clinicSiteContent.ts` です。最初のページは `/clinic/multilingual-online-clinic` です。ディレクトリの施設idは `c32c316a-a368-499b-abaf-c5c973cb67e5` です。このページに市区町村がないので、種データの施設は未確定のままです。アカウントは `clinic_memberships` で紐づけます。`pnpm dev` は Turbo で、ローカルAPIへ接続します。`/clinic/multilingual-online-clinic?preview=1` を開くと、30日間有効なCookieが保存されます。CookieがないURLは404で、`noindex` になり、サイトマップにも入りません。`?preview=0` でCookieを消します。環境変数はありません。ページを読むために、種データを入れたAPIを起動します。

ポスターに載せるリンクは `https://multilingual-online-clinic.findadoc.jp/` です。クリニックのパンくず、`/clinic/multilingual-online-clinic`、`--{id}` で終わるディレクトリのURLはそこへ転送されます。クリニックホストの予約（`https://multilingual-online-clinic.findadoc.jp/book`）は 予約アプリの `https://book.findadoc.jp/c32c316a-a368-499b-abaf-c5c973cb67e5` へ送ります（ローカルでは `http://localhost:3003/…` なので `pnpm dev:book` も起動します。[予約アプリ](book-app.md)を参照）。この施設idが再利用するパラメータです。ディレクトリのクリニックページも同じパスです。独自ページを持つクリニック（今はショーケースだけ）は、予約ページ、`/manage` のリンク、クリニックアプリのダッシュボードを自分のブランドで表示します。ヘッダーにはロゴ、ロゴが無ければワードマーク（日本語のページでは「多言語オンラインクリニック」、それ以外の言語では「Multilingual Online Clinic」）を出し、ボタンはそのクリニックの色になります。フッターは「Powered by Find a Doc, Japan」と、テーマの切り替えです。ダッシュボードのヘッダーにはログアウトと、複数のクリニックに所属する人には「クリニックを切り替え」が残ります。独自ページの無いクリニックとクリニック選択の画面は Find a Doc for Clinics のヘッダーのままです。オンライン診療のフォームでは、予約は支払い待ちで始まり、患者さんにお支払い方法のメールが届きます。種データはショーケースに架空の支払い設定（`example.com` のカードリンク、テスト銀行、見本のQRコード）を入れます。クリニックダッシュボードの設定タブで変更できます。ローカルではメールは送信されません。APIはログに出し、`apps/server/.email-previews/` にも書き出します。その中の `index.html` をブラウザで開くと、QRコード画像つきで確認できます。フォームにはサイトと同じ言語の切り替えがあり、言語を変えても入力は残ります。クリニックは 15・30・45・60 分の診察を出し、患者はクリニックの週の診療時間と臨時の受付時間（休診を除く）の中から、選んだ長さに合う開始時刻を必須で選びます。種データではショーケースの平日 9:00〜12:00 と 13:00〜17:00（日本時間）が開きます。予約フォームにサインインは不要です。クリニックの独自ページがプレビュー中の間は、一度 `?preview=1` を付けて開いてください。そのCookieが無いと予約ページは404です。予約、カレンダー、設定はクリニックアプリ（ローカルでは `http://localhost:3002/c32c316a-a368-499b-abaf-c5c973cb67e5`）にだけあり、そのクリニックのオーナーかスタッフとして招待を受けた人だけが使えます。管理者は管理アプリの「クリニックのアカウント」でクリニックのアカウントを設定し、予約は見られません。ローカルでダッシュボードを試すときは、ショーケースのオーナーになってください。管理者なら管理アプリの「クリニックのアカウント」から自分のメールアドレスを招待するか、`pnpm --filter @findadoc/server e2e:clinic-owner <あなたの Auth0 sub> c32c316a-a368-499b-abaf-c5c973cb67e5` を実行します。種データを入れ直したら、もう一度実行してください。本人確認・保険のアップロードには期限があります。AWS では毎日 Lambda が削除します。ローカルでは `pnpm --filter @findadoc/server purge:booking-uploads` で一覧を出し、`pnpm --filter @findadoc/server purge:booking-uploads:write` で削除します。localhost では、入力した回答がこのブラウザに自動で残ります。未保存のまま離れると、モデレーションと同じ確認が出ます。共有時の画像はそのクリニックのアイコンです。ランディングのヘッダーには、そのクリニックが保存したブランドカラーを使います。病院の管理者は、これまでどおり施設そのものを編集します。

同じページは2つのホストで開きます。種データを入れたAPIとサイトは、次のコマンドで起動します。

```bash
pnpm dev:seeded
```

- ドメインのパス: `http://127.0.0.1:3000/clinic/multilingual-online-clinic?preview=1`
- クリニックのホスト名: `http://multilingual-online-clinic.localhost:3000/?preview=1`

ブラウザは `*.localhost` をこのマシンに解決するので、hosts ファイルは要りません。ホスト名そのものがクリニックです。`http://multilingual-online-clinic.localhost:3000/` は `/` のまま、`/book` は予約アプリへ移ります。そのホストの他のページ、`/submit` と `/clinic/multilingual-online-clinic` も含めて、`/` へ転送されます。画像とスクリプトはそのままです。プレビューのCookieは、それを保存したホストにだけ付きます。それぞれのホストで `?preview=1` が必要です。`?preview=0` はそのホストのCookieを消します。正規URLはサブドメインです。

`www`、`api`、`mcp`、`docs`、`admin` はクリニックのホストではありません。

正規URLは `https://{slug}.findadoc.jp/` です。www のパスと共有用の id は別の入口で、どちらもそのホストへ転送されます。

### Amplify と Route 53

DNSゾーンは Route 53 のままにします。ネームサーバーは変えません。Amplify は本番ブランチで `*.findadoc.jp` を既に配信しているので、クリニックのホスト名はそのワイルドカードです。プルリクエストのプレビューは別の Amplify ホストです。`{slug}.findadoc.jp` ではありません。そのホストで `/clinic/multilingual-online-clinic?preview=1` を開きます。ビルドがそのパスにアプリのシェルを置き、クエリが30日間のCookieを保存し、ページは `https://api.findadoc.jp` からクリニックを読みます。API が `main` と `pr-<number>` を許可するのは、自分たちの Amplify アプリだけです。各アプリのスタックが自分の id を SSM に書き、API スタックがデプロイ時にそれを読んで `AMPLIFY_APP_IDS` として Lambda に渡します。新しいウェブアプリのスタックは `infra/bin/findadoc.ts` の `siteStacks` に足します。足さないと、そのプレビューは API を呼べません。ショーケースの行がそのデータベースにある必要があります。`*` は `findadoc.jp` そのものを含みません。`www`、`api`、`mcp`、`docs` に既にあるレコードは `*` より具体的なので、そのままです。クリニックのスラッグは変わりません。

リダイレクトとリライトのルールは Amplify アプリのもので、`infra/lib/webStack.ts` の `siteRules()` にあります。プレビューは本番アプリのルールを使うので、ルールの変更は `Infra` ワークフローが `main` からデプロイして初めて本番に出ます。Amplify は `<*>` をソースの末尾でしか受け付けず、それ以外の位置にあるルールは無視します。`pnpm --filter @findadoc/infra test` はそれとルールの順番を確認します。

ページはスラッシュなしのファイル（`about.html`）で、Amplify は `/about` に `about.html` を自分で返すので、ページを書き換えるルールはありません。最後のルールは、ファイルのないパスに `/404.html` をステータス404（`404-200`）で返します。その前に存在しないパスを `/<*>.html` へ書き換えるルールを置いてはいけません。書き換え先もないため、Amplify が空の404を返します。存在しない `.md` のURLには、クライアント用ルートの書き換えより前のルールが `/404.md` をステータス404で返します。マークダウン版を求めるエージェントに、`/u/<*>` の下でもHTMLを返さないためです。Amplify は `<*>` をソースの末尾でしか扱わないので、このルールのソースは正規表現（`</^.*\.md$/>`）です。最初のルールは、ドメインのみのアドレス `findadoc.jp` を `www.findadoc.jp` へ301でリダイレクトします。ドメインのソースにはパスを書けません（書くと Amplify はルールを無視します）。リクエストのパスは Amplify が引き継ぎます。クリニックのホスト名はこのルールに一致しません。Amplify はファイルのないスラッシュなしのパスをスラッシュ付きのパスへ301するので、スラッシュ付きのURLをスラッシュなしへリダイレクトするルールはループになり、作れません。代わりに、`Web` ワークフローが Amplify に公開する前に、サイトに対して `pnpm --filter @findadoc/web prerender:slash-redirects` を実行します。これがすべてのページに `about/index.html` を書き出します。`/about` へすぐ移動するページで、canonical は `/about` です（`apps/web/utils/nuxt/slashRedirects.ts`）。generate はこのファイルを書き出しません。ローカルの `serve` は `/about` に `about/index.html` を返すので、ページが自分自身へリダイレクトし続けるためです。`.github/scripts/check-site-urls.sh` はページ、スラッシュ付きのページURL、存在しないパス、マークダウンの404、ドメインのみのアドレスからのリダイレクトを確認します。`Web` ワークフローはプルリクエストのプレビューごとと、デプロイ後の www.findadoc.jp に対して実行し、`Infra` ワークフローはインフラのデプロイ後に実行します。

クリニックと医師のURLは末尾がID（`/clinic/tokyo/minato/{slug}--{id}`）で、その前のスラッグは名前と市区町村から作られます。モデレーターがどちらかを直すと、URLが変わります。`main` でだけ、`Web` ワークフローはスラッシュ付きURLの手順の前に、サイトに対して `pnpm --filter @findadoc/web prerender:moved-redirects` を実行します（`apps/web/utils/nuxt/movedDirectoryRedirects.ts`）。古いパスは、前回のデプロイが公開した `/directory-paths.json` と、公開中のサイトマップから読みます。IDがまだ公開されている古いパスごとに、`old.html` と `old/index.html` を書き出します。どちらも今のページへすぐ移動するページで、そのページがある場合は同じロケールのままです。掲載がなくなったパスは404のままです。最後に次の `/directory-paths.json` を公開します。今公開されている掲載のパスだけを残すので、非公開やアーカイブ済みの掲載の名前は載りません。この手順には履歴が必要です。新しい履歴を作ると古いパスがすべて失われるためです。本番デプロイは履歴をワークフローのアーティファクト `directory-path-history` としても90日間残し、次のデプロイは最新のものを公開中のファイルと合わせて読みます。Amplify でサイトをロールバックすると、公開中の履歴も古いものに戻るためです。この手順が失敗するのは、どちらもない場合だけです。公開中のサイトマップがない場合は警告だけです。本番デプロイ後のサイトチェックは、履歴がないと失敗します（`PATH_HISTORY=1`）。

クライアント用ルートには、アプリのシェルである `/200.html` をステータス200で返します。対象は `/book`（クリニックのホスト名から予約アプリへ移るページ）と `/dashboard`、それに `/u` の下のすべてのパスです。`/book` の下のパスはすべて、言語を保ったまま `book.findadoc.jp` の同じパスへ 301 で移ります。`/clinic-dashboard` とその下のパスは `clinics.findadoc.jp` の同じクリニックへ、`/login` はホームへ、それぞれ 301 で転送します。Amplify は順番にかかわらず、200のリライトを404-200のルールより先に適用します。そのため、これらのツリーのルールは `.md` を除く正規表現です。スラッシュのリダイレクトを書き出す手順は、`200.html` に `lang="en-US"` と `noindex` の robots タグも付けます。リダイレクト用の各ページには、そのページの `lang` とサイト名のタイトルが入ります。`robots.txt` は以前のログインが必要なパスを禁止し、古いリンクが検索結果に出ないようにします。このファイルは `apps/web/utils/seo.ts` の `robotsTxt()` から作るので、そちらを変えてからファイルを書き出し直します。

カスタムヘッダーも `webStack.ts` の `siteHeaderRules()` にあります。テキストファイルのコンテンツタイプ、`.md` の対になるファイルへの `X-Robots-Tag: noindex`（検索エンジンがコピーではなく HTML ページを登録するため）、`/_nuxt/*.js` と `/_nuxt/*.css` への1年間の `immutable` キャッシュを設定します。セキュリティヘッダー（HSTS、`X-Content-Type-Options: nosniff`、`Referrer-Policy`、`X-Frame-Options: SAMEORIGIN`、`Content-Security-Policy: frame-ancestors 'self'`）は、`infra/lib/amplifySiteStack.ts` の `SECURITY_HEADERS` がすべてのアプリのすべてのパスに同じものを付けます。`/_nuxt/builds/latest.json` はデプロイのたびに変わるので、immutable としてキャッシュしません。`HEADERS=1` を付けると `check-site-urls.sh` がヘッダーも確認します。Amplify は新しいカスタムヘッダーを次のサイト公開で初めて反映します。そのため `Infra` ワークフローはデプロイ後に main で `Web` ワークフローを起動してサイトを公開し直します。続いて `Check the live headers` ジョブが、デプロイ後の公開でヘッダーが反映されるまで最大1時間確認を繰り返します。待機中の `Web` の実行は main への新しい push で置き換わることがありますが、その場合は新しい実行が公開します。

`WebStack` は `AmplifySiteStack`（`infra/lib/amplifySiteStack.ts`）を使ったスタックの一つです。このクラスは Amplify アプリ、本番ブランチ、ドメイン上の名前と、そのアプリにだけ公開できるデプロイ用ロールとプレビュー用ロールを作ります。2つ目のウェブアプリは、同じクラスから自分のスタックを作り、アプリ名、サブドメインのプレフィックス、パッケージ、出力ディレクトリ、ルール、ロール名を渡します。そのワークフローは `pnpm --filter` でそのパッケージだけをビルドし、`bash .github/scripts/amplify-hosting.sh deploy <app-name> <branch> <publish-dir>` で公開します。プレビューは同じ `pr-<number>` のブランチ名を使い、API はどの Amplify の既定ドメインでも `main` と `pr-<number>` を既に許可しています。

### 新しいクリニックと医師のページ

クリニックと医師のページはビルド時に書き出されます。そのため、モデレーションで作成、名前変更、アーカイブしたクリニックや医師は、次のビルドまでサイトに反映されません（アーカイブしたページも次のビルドまで残ります）。モデレーターはクリニックや医師を削除せず、理由を付けてアーカイブします。記録とつながりは保管され、APIはすべての公開読み取りからそれを隠し、モデレーターはアーカイブを解除できます。予約のテスト中など、まだ公開しないクリニックは非表示にします。APIは検索、クリニックページ、ハブ、サイトマップ、医師ページからそれを外しますが、予約リンクとクリニックサイトからの予約は引き続き受け付けます。アーカイブしたクリニックは予約を受け付けません。非表示と表示に戻す操作も、次のビルドで反映されます。`Directory refresh` ワークフロー（`.github/workflows/directory-refresh.yml`）は1日1回動きます。公開APIのすべてのクリニックと医師を本番の `sitemap.xml` と比べ、ページが足りないか古いときだけ `Web` ワークフローを実行します。APIがすべてを返さなかったときはチェックが失敗し、再ビルドしません。早く公開したいときは Actions タブから実行します。ローカルでチェックだけ実行することもできます。

```bash
pnpm --filter @findadoc/web check:directory-drift
```

出力は件数だけで、名前は出しません。

### Storybook

```bash
pnpm --filter @findadoc/web storybook
```

Storybookは `http://localhost:6006` で利用できます。

### 本番ビルド

```bash
pnpm --filter @findadoc/web build
```

サイトを `apps/web/.output/public` にプリレンダリングします。

本番ではプリレンダリングを分割します。`Web` ワークフローはディレクトリを1回だけファイルに取得し、同じファイルからクリニック、医師、ハブ、ファセットのページを5つに分けて並列のジョブでプリレンダリングし、最後にまとめて公開します。シャード0は、どのビルドにもあるページ（トップ、概要、サイトマップ）も書き出し、検索用スナップショットも書き出します。サイトマップには、そのファイルから作ったクリニック、医師、ハブ、ファセットのページだけを載せます。ビルドが作っていないページは載りません。ローカルでも同じ手順を実行できます。

```bash
pnpm --filter @findadoc/web prerender:directory /tmp/prerender-directory.json
NUXT_PRERENDER_DIRECTORY_FILE=/tmp/prerender-directory.json NUXT_PRERENDER_SHARD=0/2 NUXT_BUILD_ID=local pnpm --filter @findadoc/web build
```

もう1つのシャードは `NUXT_PRERENDER_SHARD=1/2` でビルドします。それぞれの `apps/web/.output/public` を別の場所に移してから、シャード0を先頭にしてまとめます。まとめるときにビルドマニフェストも結合するので、ブラウザは各ページのペイロードを読み込めます。

```bash
pnpm --filter @findadoc/web prerender:merge /tmp/site /tmp/shard-0 /tmp/shard-1
```

シャードの数の決め方：`Prerender N of M` の各ジョブは、ルート数と秒数をワークフロー実行のサマリーに1行書きます。シャードは担当の量にかかわらず、セットアップとアプリのビルドに約1分かかります。2026年11月は、5,134ルートを4シャードで、1シャードあたり25〜31秒でした。ディレクトリが大きくなってもビルドを短く保つため、本番は5シャードです。いちばん遅いシャードが約10分に近づいたらシャードを増やします。ジョブの上限45分より十分短く保つためです。どのシャードも数秒で終わるなら減らします。シャードごとに約1分のセットアップがかかるからです。上限は `apps/web/utils/prerenderShard.ts` の `PRERENDER_SHARD_MAX`（16）です。数は `.github/workflows/web.yml` のシャードの一覧で決まります。

`NUXT_PRERENDER_SHARD` は `index/count` の形です。同じビルドのシャードは、同じディレクトリファイルと同じ `NUXT_BUILD_ID` を使います。どちらも設定しないと、1回のビルドがディレクトリを取得してすべてのページを書き出します。ディレクトリはランタイム設定ではなく、モジュールとしてサーバービルドに含めます。Nitroはページを1つ書き出すたびにランタイム設定をコピーするため、ディレクトリをそこに置くと、ディレクトリが大きくなるほどすべてのページが遅くなります。

## API（`apps/server`）

!!! note
    APIのローカルPostgresデータベースにはDockerが必要です。起動していなければ `pnpm db:reset` が起動します。

```bash
pnpm db:start            # ローカルのPostgresデータベースをDockerで 127.0.0.1:54322 に起動
pnpm check:db            # ローカルデータベースが 127.0.0.1:54322 で動いているか確認
pnpm db:reset            # ローカルデータベースを削除して再作成し、すべてのマイグレーションを適用
pnpm db:seed             # シードデータを投入
pnpm dev:server          # APIを起動
```

これらのコマンド、API、APIのテストはすべて `PGHOST` と `PGPORT` で接続先のデータベースを決めます。既定値は `127.0.0.1` と `54322` です。`pnpm db:reset` と `pnpm db:seed` は、このマシン以外のホストを拒否します。

### ポート54322が使われている { #port-taken }

`pnpm db:start` は、ポートを使っているDockerコンテナの名前を表示します。このマシンにインストールしたPostgresなどDocker以外のものは、「Docker以外」とだけ表示します。そのプロセスは `lsof` で調べてください。リセットやシードの前に、ポートを使っているものを止めてください。止めないと、これらのコマンドは `findadoc-db` ではなくそのデータベースを書き換えます。Dockerコンテナを止めてもデータは消えません。

```bash
lsof -nP -iTCP:54322 -sTCP:LISTEN  # Dockerかどうかにかかわらず、ポートを使っているプロセス
docker stop <container>            # コンテナの場合：pnpm db:start が表示した名前
pnpm db:start
```

このマシンにインストールしたPostgresは、サービス管理ツールで止めてください（`brew services stop postgresql@17`、`sudo systemctl stop postgresql`）。動かしたままにする場合は、下の手順で別のポートを使ってください。

もう一方のデータベースを動かしたままにする場合は、別のポートを使い、すべてのコマンドとAPIに同じ `PGPORT` を設定してください。

```bash
PGPORT=54333 pnpm db:start
PGPORT=54333 pnpm db:reset
```

### デバッグ

VS CodeでAPIをデバッグできます：**Run and Debug**タブを開き、**JavaScript Debug Terminal**を選択し、そのターミナルで`pnpm dev:server`を実行してください。デバッガーが自動的に接続されます。行番号をクリックしてブレークポイントを追加してください。

### Apollo Explorerでのテスト

APIが `http://127.0.0.1:4000` で起動したら：

1. メニューから**Explorer**セクションに移動
2. 「Root Types」の下にある**query: Query**をクリック
3. **+**ボタンをクリックして利用可能なフィールドを表示
4. フィールドを選択してクエリビルダーに追加
5. IDが必要な型（例：`Facility`や`HealthcareProfessional`）の場合、**Variables**ウィンドウにIDを文字列として追加

## MCPサーバー（`apps/mcp`）

```bash
pnpm dev:mcp             # STDIO（Claude CodeとMCP Inspector用）
pnpm dev:mcp:http        # Streamable HTTP
pnpm --filter @findadoc/mcp build
```

ツール一覧とクライアントの設定は `apps/mcp/README.md` を参照してください。

## GraphQLの型

`apps/server/src/typeDefs/schema.graphql` が唯一のスキーマです。サイト、API、MCPサーバーは、そこから生成された型を `@findadoc/graphql` 経由でインポートします。スキーマを変更したら型を再生成し、`packages/graphql/src/index.ts` をコミットしてください：

```bash
pnpm generate
pnpm --filter @findadoc/graphql build
```

コミットされた型がスキーマと一致しない場合、CIが失敗します。

## リンティングとテスト

```bash
pnpm lint                # すべてのパッケージ
pnpm lint:fix
pnpm typecheck           # ロケールキーのチェックを含む
pnpm test                # web、MCP、utilsのユニットテスト（カバレッジ付き）
pnpm test:server         # APIのテスト（カバレッジ付き、ローカルデータベースが必要）
pnpm test:e2e            # ウェブサイトと管理アプリのPlaywright
```

Playwright はモデレーター権限を持つ Auth0 テストユーザーでサインインし、管理アプリのモデレーションのスペックは実際に編集を保存します。接続先はローカル API だけにしてください。テストモード（`NUXT_IS_TESTING_MODE`）では、クエリは常に `http://127.0.0.1:4000` に送られます。すべてのスペックは、それぞれのアプリの `tests/e2e/fixtures.ts` から `test` を読み込み、これが `api.findadoc.jp` への通信をブロックして、呼び出したテストを失敗させます。ページのモックは `api.findadoc.jp` に一致させないでください。その `route.continue()` がこのブロックを飛ばしてしまいます。

ウェブサイトのリントは、`eslint-plugin-better-tailwindcss` で Tailwind のクラスを `packages/web-base/assets/css/tailwind.css` と照合します。Tailwind v4 の正規の書き方があるクラス（`h-5 w-5` は `size-5`）、非推奨や不明なクラス、矛盾・重複するクラス、余分な空白、Tailwind の順序に沿わないクラス（`btn` などのコンポーネントクラスが先頭）があると失敗します。ほとんどは `pnpm lint:fix` で直ります。Tailwind ではないフック用のクラスは、`apps/web/eslint.config.js` のルールの `ignore` に加えます。

ユニットテストはカバレッジ報告を出し、パッケージの Vitest しきい値を下回ると失敗します。API と MCP のしきい値はウェブサイトより高く、`@findadoc/utils` も対象です。

1つのパッケージのタスクだけを実行するには `--filter` を使います：

```bash
pnpm --filter @findadoc/web test:unit
pnpm --filter @findadoc/utils test:coverage
```

## ドキュメントサイト（`apps/docs`）

このサイトは[Zensical](https://zensical.org/)で構築されています。仮想環境に一度インストールしてください：

```bash
cd apps/docs
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

その後、仮想環境を有効にした状態でリポジトリのルートから：

```bash
pnpm docs                # http://127.0.0.1:8000 でプレビュー
pnpm docs:build          # apps/docs/site にサイトを出力
pnpm lint:docs           # ドキュメントがモノレポと一致しているか確認
```

これらのページをいつ・どのように更新するかは[ドキュメントの書き方](../contributing/docs.md)を参照してください。

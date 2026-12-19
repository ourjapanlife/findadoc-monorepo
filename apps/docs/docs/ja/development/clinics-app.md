# クリニックアプリ

`apps/clinics` は Find a Doc for Clinics です。クリニックのオーナーとスタッフが `clinics.findadoc.jp` でログインし、予約リクエスト、カレンダー、チーム、設定を管理します。管理アプリと同じく、共有レイヤー（`packages/web-base`）の上に作った静的な Nuxt のシングルページアプリで、専用の Amplify アプリとデプロイ用ワークフローを持ちます。API はサイトと同じものを使います。

Find a Doc は4つのアプリからなり、それぞれ別のホストで動きます。

| アプリ | ホスト | ログインする人 |
| --- | --- | --- |
| ディレクトリ（`apps/web`） | `findadoc.jp` | いません。患者はアカウントなしで検索できます。 |
| 予約（`apps/book`） | `book.findadoc.jp` | いません。患者はアカウントなしで予約できます。[予約アプリ](book-app.md)を参照。 |
| 管理（`apps/admin`） | `admin.findadoc.jp` | モデレーターと管理者 |
| クリニック（`apps/clinics`） | `clinics.findadoc.jp` | クリニックのオーナーとスタッフ |

## ページ

| パス | ページ |
| --- | --- |
| `/` | 所属するクリニック（予約あり、または掲載のみ）、医師プロフィール、申請の一覧。クリニックが1つだけでほかに何もなければ、そのクリニックを開きます。 |
| `/{facilityId}` | 1つのクリニックのダッシュボード。予約を受けるクリニックにはリクエスト、カレンダー、エクスポート、設定、チーム、掲載情報を管理するクリニックには掲載情報、そのオーナーには医師のタブがあります（`?tab=`）。`?booking={id}` で1件のリクエストを開きます。 |
| `/claim` | クリニックを探して申請を始めます。サイトのクリニックページは `?facility={id}` 付きでここへリンクします。 |
| `/claim/{claimId}` | 1件の申請。本人情報、書類1点、送信、そしてモデレーターの電話で伝えたコードの入力。 |
| `/profile` | クリニックからメールで招待された医師本人のプロフィール。 |

## 掲載情報の管理申請

掲載情報を管理するのに、当サービスで予約を受ける必要はありません。ログインした人は誰でも、公開中のクリニックを申請できます。氏名と役職を入力し、代理する権限があることを確認したうえで、公的書類を1点（保険医療機関指定通知書、診療所開設届の写し、または履歴事項全部証明書）アップロードします。ログインのメールアドレスがクリニックのウェブサイトと同じドメインなら連絡先の確認は自動で通ります。そうでなければ、モデレーターが掲載中の電話番号にかけてコードを伝え、申請者がそれを入力します。モデレーターが管理アプリ（`/claims`）で承認すると、申請者が掲載情報のオーナーになります。

オーナーは電話番号、ウェブサイト、メール、対応言語、診療時間、支払い方法、提供している診療、患者向けのお知らせをすぐに変更できます。名称、所在地、地図のピンはモデレーターの確認を経ます（管理アプリの `/change-requests`）。オーナーは掲載中の医師をメールで招待し、医師はそのメールでログインして、対応言語、専門分野、性別、メッセージを編集し、医籍登録番号を送ります。モデレーターが厚生労働省の検索で確認します（`/license-checks`）。氏名の変更もモデレーターの確認を待ちます。

予約は別です。予約プランを始めるのは管理者だけで、管理アプリのクリニックアカウントにある「予約を受け付ける」スイッチで切り替えます。ルール、保存するデータ、保存期間は `apps/server/docs/listing-claims.md` にあります。全体の構成と書類の保存方法は[掲載情報の確認](listing-verification.md)にまとめています。

サイトの古い `/clinic-dashboard/{facilityId}` は、どの言語のパスでも、このアプリの `/{facilityId}` へ 301 で転送します。古いメールのリンクもそのまま使えます。`{slug}.findadoc.jp/dashboard` も、スタッフをこのアプリの自分のクリニックへ送ります。予約メールのリンクはこのアプリを指します（`apps/server/src/booking/links.ts` の `clinicDashboardUrl`）。本番は `https://clinics.findadoc.jp`、それ以外の API は `http://localhost:3002` を指します。本番ではないデプロイ済みの API は、自分のクリニックアプリを `CLINICS_URL` に設定します。

## 使える人

- アプリはどのページを表示する前にもセッションを確認します（`components/ClinicsSession.vue`）。ログインしていない人は Auth0 へ移動し、ログイン後に同じパスへ戻ります。
- どのクリニックが見えて何を変更できるかは、API が `apps/server/docs/booking-access.md` の予約ルールで決めます。オーナーとスタッフに見えるのは自分のクリニックの予約だけです。管理者とモデレーターはここでも予約にアクセスできず、アプリが権限を足すこともありません。
- ヘッダーにはクリニックのロゴと色が付きます。言語の切り替え、複数のクリニックに所属するアカウント向けの「クリニックを切り替え」、ログアウトがあります。

## 言語

クリニックのスタッフはいろいろな言語で働くため、サイトのすべての言語に対応します。言語はブラウザの設定から選び、選んだ言語は `findadoc_clinics_locale` クッキーに残します。パスに言語は入りません。ロケールファイルは `apps/clinics/i18n/locales/*.json` で、サイトと同じく `pnpm lint:locales` で確認します。

## ローカルで動かす

クリニックアプリとローカルの API を起動します。

```bash
pnpm dev:clinics
```

アプリは `http://localhost:3002` で動きます。ほかのアプリと同じ Auth0 アプリケーションでログインします。localhost では Auth0 がセッションを localStorage に保存するので、再読み込みしてもログインしたままです。デプロイしたアプリはメモリにだけ保存します。

クリニックのロゴはサイトのファイルなので、アプリは `https://www.findadoc.jp` から読み込みます。ローカルのシードにあるショーケースのクリニックは `apps/server/docs/booking-showcase.md` にあります。

## テスト

```bash
pnpm --filter @findadoc/clinics test
```

- `apps/clinics/tests/*.test.ts` は普通の Node で動きます。ログインの設定、セッションの状態、クリニックのロゴ、テストモードを確認します。
- `apps/clinics/tests/vitest/` は jsdom 上の Nuxt 環境で動きます（`vitest.nuxt.config.ts`）。ダッシュボードのタブ、支払い設定、週の受付時間、エクスポート、カレンダーの日本時間、各タブを見られる人を確認します。

`apps/clinics/tests/e2e/` の Playwright のテストは、Auth0 のテストユーザーでログインし、そのユーザーをショーケースのクリニックのオーナーにして、ローカルのシードの予約を実際に変更します。患者はサイトで予約するので、先にサイトの e2e サーバー（`pnpm --filter @findadoc/web dev:e2e`、ポート 4242）とローカルの API を起動し、Auth0 のテスト用の認証情報を `apps/clinics/.env` に入れてください。

```bash
pnpm --filter @findadoc/clinics test:e2e:headless
```

Playwright はクリニックアプリの `dev:e2e` スクリプトを起動します。ポート 3002 のテストモードのビルドです。テストモードでは、セットアップが書き込む `auth_token` クッキーからアクセストークンを取り、API はそのトークンも確認します。`NUXT_IS_TESTING_MODE` を設定するのは Playwright のワークフローだけです。`clinics.yml` が設定すると `tests/testingMode.test.ts` が失敗します。スペックは予約アプリで患者として予約します。予約アプリが `http://localhost:3003` 以外で動いているときは `E2E_BOOK_URL` を設定してください。

## セキュリティ

- すべてのページが `noindex` で、`robots.txt` はすべてを拒否し、Amplify は `X-Robots-Tag: noindex, nofollow` を送ります。
- アナリティクスは読み込みません。Sentry はサイトと同じ設定です（`sendDefaultPii: false`）。患者の回答が URL やログに入ることはありません。
- Content-Security-Policy は `infra/lib/clinicsStack.ts` の `CLINICS_CONTENT_SECURITY_POLICY` です。スクリプトはアプリ自身のオリジンからだけ読み込みます。ビルドはインラインのスクリプトをすべてファイルに移し（`packages/web-base/nuxt/externalInlineScripts.ts`）、1つでも残るとビルドが失敗します。画像はサイト（ロゴ）とアップロード用バケット（支払いの QR 画像）から読み込みます。ブラウザが通信するのは API、Auth0、Sentry、それに署名付き URL でアップロードを受け付けるアップロード用バケットだけです。

## デプロイ

`.github/workflows/clinics.yml` は、アプリのビルドに使うもの（`tests/` 以外の `apps/clinics`、共有パッケージ、API のスキーマ `apps/server/src/typeDefs/schema.graphql`、ワークスペースと CI のセットアップのファイル）に触れるプルリクエストと `main` への push のたびにアプリをビルドします。テストだけの変更ではデプロイしません。公開先は Amplify アプリ `findadoc-clinics` で、push なら `main`、プルリクエストなら `pr-<番号>` のプレビューです。プルリクエストを閉じると `web-preview-cleanup.yml` がプレビューを削除します。

`FindadocClinics` スタックが Amplify アプリと GitHub のロールを作り、インフラのワークフローがデプロイのたびにアプリを公開します。スタックはアプリ ID を SSM パラメーター `/findadoc/amplify/findadoc-clinics/app-id` にも書きます。API スタックはデプロイ時にそれを読むので、誰も ID を写さなくても、API はこのアプリの `main` と `pr-<番号>` のオリジンを受け付けます。

Auth0 は AWS の外にあるので、一度だけ手で設定します。Auth0 アプリケーションの Allowed Callback URLs、Allowed Logout URLs、Allowed Web Origins に `https://clinics.findadoc.jp` と `http://localhost:3002` を追加します。プレビューのために `https://*.<アプリ ID>.amplifyapp.com` も追加します。アプリ ID はスタックの出力 `AmplifyAppId` です。

請求は後で、このアプリの中にクリニックごとのオーナー専用ページとして加わります。

ホスティングの詳細は `infra/README.md` にあります。

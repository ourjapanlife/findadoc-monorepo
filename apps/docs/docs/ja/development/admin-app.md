# 管理アプリ

`apps/admin` は、モデレーターと管理者がログインするアプリで、`admin.findadoc.jp` で動きます。共有レイヤー（`packages/web-base`）の上に作った静的な Nuxt のシングルページアプリで、専用の Amplify アプリとデプロイ用ワークフローを持ちます。API はサイトと同じものを使います。

モデレーションはこのアプリで行います。一覧ごとにパスがあり、記録ごとにページがあります。

| パス | ページ |
| --- | --- |
| `/submissions`、`/submissions/{id}` | 投稿の一覧と、一件の確認フォーム |
| `/facilities`、`/facilities/new`、`/facilities/{id}` | 施設の一覧、作成フォーム、編集フォーム |
| `/healthcare-professionals`、`/healthcare-professionals/new`、`/healthcare-professionals/{id}` | 医療従事者の一覧、作成フォーム、編集フォーム |
| `/clinics`、`/clinics/{facilityId}` | クリニックのアカウントの一覧（管理者のみ）と、1つのクリニックのアカウント。オーナーやスタッフの招待と削除、通訳やSMSの有効化ができます。クリニックの予約ダッシュボードは[クリニックアプリ](clinics-app.md)にあります。 |

パスと画面の対応は `apps/admin/utils/moderationRoutes.ts` の `moderationRoute` が決めます。モデレーションはこのアプリにしかありません。サイトにはマイページがなく、`/my-page` は404です。サイトには誰もサインインしません。クリニックのオーナーとスタッフは[クリニックアプリ](clinics-app.md)にサインインします。投稿の一覧は、モデレーターの対応を待っている「新規」と「ユーザーからの指摘」を表示した状態で開きます。

## 使える人

- アプリはページを表示する前にセッションを確認します。ログインしていない人は Auth0 に移動し、同じパスに戻ってきます。
- ログインした人には、モデレーションまたは管理のスコープ（`read:submissions`、`write:clinic_memberships`、`read:users`、`read:logs` のいずれか）が必要です。それ以外の人には「アクセス権がありません」と表示され、データは読み込まれません。
- メニューは有効なスコープ（`currentUserAccess`）から作られます。クリニックのアカウントには `write:clinic_memberships` が必要なので、モデレーターには表示されず、モデレーターが `/clinics` を開くと「ページが見つかりません」と表示されます。
- API はすべての呼び出しを改めて確認します。アプリが決めるのは表示する内容だけです。

ルールは `apps/admin/utils/adminAccess.ts` と `apps/admin/utils/adminSession.ts` にあります。

## 言語

英語と日本語だけです。モデレーターと管理者はこの二つの言語で作業し、ディレクトリのデータもこの二つで持っています。翻訳ファイルは `apps/admin/i18n/locales/en.json` と `ja.json` で、`pnpm lint:locales` がサイトと同じように確認します。言語はブラウザーから選び、Cookie は使いません。

## ローカルで動かす

管理アプリとローカル API を起動します。

```bash
pnpm dev:admin
```

アプリは `http://localhost:3001` で動きます。サイトと同じ Auth0 アプリケーションでログインするので、サイトのモデレーターのアカウントがそのまま使えます。localhost では Auth0 がセッションを localStorage に保存するので、再読み込みしてもログインしたままです。デプロイしたアプリではメモリに保存します。

ローカル API で動かしているとき、クリニックのページなどアプリの外へのリンクは、ローカルのサイト（`http://localhost:3000`）に向かいます。リンク先も開くなら、`pnpm --filter @findadoc/web dev` でサイトだけを起動してください。`pnpm dev:web` は同じポートで二つ目の API を起動してしまいます。

## テスト

```bash
pnpm --filter @findadoc/admin test
```

このコマンドは二つのテストを実行します。

- `apps/admin/tests/*.test.ts` は通常の Node で動きます。アプリと各項目を開ける人、ロールごとのメニュー、モデレーションのパス、ログインの設定、テストモード、インラインスクリプトの処理を確認します。
- `apps/admin/tests/vitest/` は jsdom 上の Nuxt 環境（`vitest.nuxt.config.ts`）で動きます。モデレーションのコンポーネント、コンポーザブル、Pinia ストアを確認します。

`apps/admin/tests/e2e/` の Playwright のスペックは Auth0 のテストユーザーでサインインし、ローカルのシードに実際に編集を保存します。ローカル API を起動し、Auth0 テストユーザーの認証情報を `apps/admin/.env` に入れてから実行します。

```bash
pnpm --filter @findadoc/admin test:e2e:headless
```

Playwright は管理アプリの `dev:e2e` スクリプト（ポート3001のテストモードのビルド）を起動します。テストモードでは、アプリは Auth0 のページではなく、セットアップが書き込む `auth_token` Cookie からアクセストークンを読みます。そのトークンは API が引き続き検証します。`NUXT_IS_TESTING_MODE` を設定するのは Playwright のワークフローだけです。`admin.yml` が設定すると `tests/testingMode.test.ts` が失敗します。

## セキュリティ

- すべてのページは `noindex` で、`robots.txt` はすべてを拒否し、Amplify は `X-Robots-Tag: noindex, nofollow` を送ります。サイトのどのページからもリンクしません。
- アナリティクスは読み込みません。Sentry はサイトと同じ設定です（`sendDefaultPii: false`）。
- Content-Security-Policy は `infra/lib/adminStack.ts` の `ADMIN_CONTENT_SECURITY_POLICY` です。スクリプトはアプリ自身のオリジンからだけ読み込みます。ビルドはインラインスクリプトをすべて `/_nuxt/` のファイルに移し（`packages/web-base/nuxt/externalInlineScripts.ts`）、残っていればビルドが失敗します。ほかに許可するオリジンは API、Auth0、Sentry だけです。

## デプロイ

`.github/workflows/admin.yml` は、`apps/admin`、共有パッケージ、ワークスペースのファイルに触れるすべてのプルリクエストと `main` への push でアプリをビルドします。公開先は Amplify の `findadoc-admin` アプリで、push では `main`、プルリクエストでは `pr-<番号>` のプレビューです。プルリクエストを閉じると `web-preview-cleanup.yml` がプレビューを削除します。`apps/admin` だけの変更ではサイトのワークフローは動きません。`packages/web-base` の変更では両方が動きます。

公開は Amplify アプリができるまで待ちます。最初に一度だけ次の作業をします。

1. サイトの Auth0 アプリケーションで、Allowed Callback URLs、Allowed Logout URLs、Allowed Web Origins に `https://admin.findadoc.jp` と `http://localhost:3001` を追加します。
2. 変更をマージします。インフラのワークフローが `FindadocAdmin` スタックをデプロイします。
3. リポジトリの設定で、変数 `ADMIN_APP_DEPLOYED` を値 `true` で追加します。変数を設定しても何も動かないので、一度だけ手で公開します：`gh workflow run admin.yml --ref main`。それ以降は、アプリに触れる `main` への push と、インフラのデプロイのたびに公開されます。
4. API がプレビューを受け付けるように、`infra/lib/environment.ts` の `API_AMPLIFY_APP_IDS` に管理アプリの ID（スタックの `AmplifyAppId` 出力、`d3pey48152keu7`）を追加し、同じ三つの Auth0 の一覧に `https://*.d3pey48152keu7.amplifyapp.com` を追加します。どちらも済んでいます。

ログインが Cognito に移るまで、管理アプリはサイトの Auth0 アプリケーションを共有します。管理アプリだけの二要素認証はその移行で入ります。

ホスティングの詳細は `infra/README.md` にあります。

# 管理アプリ

`apps/admin` は、モデレーターと管理者がログインするアプリで、`admin.findadoc.jp` で動きます。共有レイヤー（`packages/web-base`）の上に作った静的な Nuxt のシングルページアプリで、専用の Amplify アプリとデプロイ用ワークフローを持ちます。API はサイトと同じものを使います。

現時点では土台だけです。ログインし、できることを確認し、各項目をサイト上のモデレーションにリンクします。モデレーションのページは次の変更でここに移ります。

## 使える人

- アプリはページを表示する前にセッションを確認します。ログインしていない人は Auth0 に移動し、同じパスに戻ってきます。
- ログインした人には、モデレーションまたは管理のスコープ（`read:submissions`、`write:clinic_memberships`、`read:users`、`read:logs` のいずれか）が必要です。それ以外の人には「アクセス権がありません」と表示され、データは読み込まれません。
- メニューは有効なスコープ（`currentUserAccess`）から作られます。クリニックのアカウントには `write:clinic_memberships` が必要なので、モデレーターには表示されません。
- API はすべての呼び出しを改めて確認します。アプリが決めるのは表示する内容だけです。

ルールは `apps/admin/utils/adminAccess.ts` と `apps/admin/utils/adminSession.ts` にあります。

## 言語

英語と日本語だけです。モデレーターと管理者はこの二つの言語で作業し、ディレクトリのデータもこの二つで持っています。翻訳ファイルは `apps/admin/i18n/locales/en.json` と `ja.json` で、`pnpm lint:locales` がサイトと同じように確認します。言語はブラウザーから選び、Cookie は使いません。

## ローカルで動かす

管理アプリとローカル API を起動します。

```bash
pnpm dev:admin
```

アプリは `http://localhost:3001` で動きます。ログインには管理アプリの Auth0 クライアント ID が必要です。`apps/admin/.env` に書きます。

```bash
NUXT_PUBLIC_AUTH0_CLIENT_ID=<管理アプリのクライアント ID>
```

クライアント ID は秘密ではありませんが、`.env` ファイルは git に入れません。ID がないと、ログインが設定されていないと表示されます。localhost では Auth0 がセッションを localStorage に保存するので、再読み込みしてもログインしたままです。デプロイしたアプリではメモリに保存します。

ローカル API で動かしているとき、メニューはローカルのサイト（`http://localhost:3000`）にリンクします。リンク先も開くなら、`pnpm dev:web` でサイトも起動してください。

## テスト

```bash
pnpm --filter @findadoc/admin test
```

`apps/admin/tests/` のユニットテストは、アプリを開ける人、ロールごとのメニュー、ログインの設定、インラインスクリプトの処理を確認します。

## セキュリティ

- すべてのページは `noindex` で、`robots.txt` はすべてを拒否し、Amplify は `X-Robots-Tag: noindex, nofollow` を送ります。サイトのどのページからもリンクしません。
- アナリティクスは読み込みません。Sentry はサイトと同じ設定です（`sendDefaultPii: false`）。
- Content-Security-Policy は `infra/lib/adminStack.ts` の `ADMIN_CONTENT_SECURITY_POLICY` です。スクリプトはアプリ自身のオリジンからだけ読み込みます。ビルドはインラインスクリプトをすべて `/_nuxt/` のファイルに移し（`apps/admin/modules/externalInlineScripts.ts`）、残っていればビルドが失敗します。ほかに許可するオリジンは API、Auth0、Sentry だけです。

## デプロイ

`.github/workflows/admin.yml` は、`apps/admin`、共有パッケージ、ワークスペースのファイルに触れるすべてのプルリクエストと `main` への push でアプリをビルドします。公開先は Amplify の `findadoc-admin` アプリで、push では `main`、プルリクエストでは `pr-<番号>` のプレビューです。プルリクエストを閉じると `web-preview-cleanup.yml` がプレビューを削除します。`apps/admin` だけの変更ではサイトのワークフローは動きません。`packages/web-base` の変更では両方が動きます。

公開は Amplify アプリができるまで待ちます。最初に一度だけ次の作業をします。

1. 管理アプリ用の Auth0 アプリケーション（シングルページアプリ、同じテナントと API）を作ります。コールバック、ログアウト、Web オリジンとして `https://admin.findadoc.jp`、`http://localhost:3001`、プレビューのドメイン `https://*.<管理アプリの ID>.amplifyapp.com` を許可します。
2. 変更をマージします。インフラのワークフローが `FindadocAdmin` スタックをデプロイします。
3. リポジトリの設定で、変数 `ADMIN_AUTH0_CLIENT_ID`（クライアント ID）と `ADMIN_APP_DEPLOYED`（`true`）を追加します。
4. API がプレビューを受け付けるように、`infra/lib/environment.ts` の `API_AMPLIFY_APP_IDS` に管理アプリの ID を追加します。

ホスティングの詳細は `infra/README.md` にあります。

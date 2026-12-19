# 掲載情報の確認

クリニックは、当サービスで予約を受けなくても Find a Doc の掲載情報を自分で管理でき、医師は自分のプロフィールを管理できます。このページでは、全体の構成を説明します。誰が何を証明するか、各データをどこに保存するか、アップロードされた書類をどう保存して削除するか、どのコードが各手順を担当するかです。

API のルール文書は `apps/server/docs/listing-claims.md` です。ルールを変えたら両方を更新してください。

## 構成

```text
 clinics.findadoc.jp (apps/clinics)              admin.findadoc.jp (apps/admin)
 ┌──────────────────────────────┐                ┌──────────────────────────────┐
 │ /claim, /claim/{id}          │                │ /claims, /claims/{id}        │
 │ /{facilityId}?tab=listing    │                │ /change-requests             │
 │ /{facilityId}?tab=doctors    │                │ /license-checks              │
 │ /profile                     │                │ 「予約を受け付ける」スイッチ │
 └──────────────┬───────────────┘                └──────────────┬───────────────┘
                │ GraphQL（Auth0 トークン）                      │ GraphQL（Auth0 トークン、
                ▼                                                ▼  write:listing_claims）
 ┌────────────────────────────────────────────────────────────────────────────────┐
 │ API (apps/server/src/listing)                                                  │
 │ access.ts → claimService.ts, listingService.ts, changeRequests.ts,             │
 │             professionalService.ts, bookingPlans.ts                            │
 └───────┬──────────────────────────────┬──────────────────────────────┬──────────┘
         │ Kysely                       │ 署名付き PUT / GET           │ DeleteObject
         ▼                              ▼                              ▼
 ┌──────────────────┐        ┌───────────────────────────────┐   ┌──────────────────────┐
 │ Postgres         │        │ S3 findadoc-uploads-{account} │◄──│ findadoc-booking-    │
 │ listing_claims … │        │ uploads/claim/{claim}/{id}.*  │   │ purge（毎日の Lambda）│
 └──────────────────┘        └───────────────────────────────┘   └──────────────────────┘
```

ブラウザが話す相手は API だけです。例外は書類ファイルそのもので、API が署名した URL で S3 へ直接送ります。サイト（`apps/web`）にはログインがありません。クリニックページは修正の案内の下で `https://clinics.findadoc.jp/claim?facility={id}` へリンクします。

## 誰が何を証明するか

| 人 | 証明すること | 方法 | できるようになること |
| --- | --- | --- | --- |
| クリニックの代表者 | クリニックを代表していること | 氏名、役職、確認事項への同意。公的書類1点。連絡先の確認（下記） | 掲載情報のオーナーになる。編集し、医師を招待する |
| クリニックのスタッフ | 追加の証明なし | オーナーが招待（今のところ予約を受けるクリニックのみ） | 掲載情報を見る |
| 医師 | 掲載されている本人で、免許があること | オーナーがメールで招待し、本人がそのメールでログインし、医籍登録番号と登録年を送る | 自分のプロフィールを編集する |
| モデレーター | `write:listing_claims` を持つこと | Auth0 のロール（Moderator、Admin、Dev） | 申請、変更、医籍を判定する |
| 管理者 | `write:clinic_memberships` を持つこと | Auth0 のロール | クリニックの予約をオン・オフする |

申請者の確認済みログインメールがクリニックのウェブサイトと同じドメインなら、連絡先の確認は自動で通ります（`claimRules.ts` の `emailMatchesWebsite`。`gmail.com` や `docomo.ne.jp` などの共用ドメインは対象外）。それ以外では、申請者が送信済みの申請ページで「コードをメールで送る」を押します（`emailListingClaimContactCode`）。API は、申請前から掲載されていたメールアドレスに6桁のコードを日本語と英語で送り、申請者の名前と役職も記載します。その受信箱を見ている人がコードを伝え、申請者が申請ページに入力します。誰も電話をかける必要がないので、日本語を話さないモデレーターでも確認できます。1件の申請で送れるメールは最大5通、10分に1通までです（`CONTACT_CODE_EMAIL_MAX`、`CONTACT_CODE_EMAIL_INTERVAL_MS`）。

電話は、掲載情報にメールアドレスがない場合や、申請者がメールを受け取れない場合の代わりの手段です。モデレーターが管理アプリで「電話確認を始める」を押すと6桁のコードが1度だけ表示されます。モデレーターは申請前から掲載されていた電話番号にかけ、申請者を名指しで呼び出し、コードを伝えます。承認されるまで掲載情報のメールアドレスと電話番号は変更できないので、申請者がメールや電話を自分に向けることはできません。メールのコードと電話のコードは同じ枠を使い、新しいほうが古いほうを置き換えます。

## データモデル

5つのテーブルはすべて `apps/server/supabase/migrations/20261218090000_listing_claims.sql` で作ります。行単位セキュリティを有効にし、公開ロールには権限を与えず、読み書きできるのは `findadoc_api` だけです。

| テーブル | 1行が表すもの | 主な列 |
| --- | --- | --- |
| `listing_claims` | 1人による1施設の管理申請 | `facility_id`、`auth0_sub`、`email`（確認済み・小文字）、`status`、`claimant_name`、`claimant_title`、`attested_at`、`email_domain_matched`、`contact_code_hash`、`contact_code_attempts`、`contact_verified_at`、`document_kind`、`document_object_key`、`document_content_type`、`submitted_at`、`decided_by`、`decided_at`、`decision_note` |
| `facility_verifications` | 施設のオーナーが確認されたことの記録 | `facility_id`（主キー）、`source`（`claim` または `admin`）、`claim_id`、`verified_by`、`verified_at` |
| `booking_plans` | 当サービスで予約を受ける施設 | `facility_id`、`source`（`backfill` または `admin`） |
| `professional_accounts` | 医師とログインの結び付き | `hps_id`（一意）、`invited_email`、`invited_by_facility_id`、`auth0_sub`（ログインするまで null）、`license_status`、`license_number`、`license_year`、`license_decided_at` |
| `listing_change_requests` | モデレーターの確認を待つ、オーナーまたは医師の変更 | `facility_id` か `hps_id`（どちらか一方）、`changes`（jsonb）、`status`、`requested_by`、`decided_by`、`decision_note` |

オーナーであること自体に新しいテーブルはありません。承認すると、予約ですでに使っている `clinic_memberships` に確定済みの `owner` 行を追加し、`facility_verifications` を書きます。両方がある施設は、掲載情報として管理されています。

コードが前提にしているルールはデータベースでも強制するので、バグがあっても中途半端な申請は保存されません。

- 1人・1施設あたり開いている申請（`draft` か `pending`）は1件（`listing_claims_open_key`）
- `pending`、`approved`、`rejected` の申請には、氏名、役職、同意、書類、`submitted_at` がある（`listing_claims_pending_complete`）
- `approved` の申請は連絡先の確認を通っている（`listing_claims_approved_contact`）
- `decided_at` は申請が `approved` か `rejected` のときだけ入る
- 確認待ちの変更は施設または医師ごとに1件
- 医籍登録番号は1〜6桁、登録年は1940〜2100

## 申請の流れ

```text
 startListingClaim ──► draft ──submitListingClaim──► pending ──decide(承認)──► approved
                         │                             │   └──decide(却下)───► rejected
                         └──────withdraw───────────────┴──withdraw───────────► withdrawn
```

1. **開始**（`startListingClaim`）。施設が申請できることが条件です（`isClaimableFacility`：公開中で、アーカイブや非表示ではなく、市区町村がある。またはオンライン診療で確認済み。テスト用クリニックは非表示でも申請できます）。すでに掲載情報を管理している人は断られます。オーナーがいるクリニックにも申請でき、承認すると2人目のオーナーが加わるので、モデレーターは1人目と同じように申請者を確認します。もう一度開始すると、開いている申請を返します。API はメールがウェブサイトと一致するかを記録します。
2. **ご本人情報**（`updateListingClaim`）。氏名、役職、`attest: true`。
3. **書類**（`createListingClaimDocumentUploadUrl`、続いて `setListingClaimDocument`）。下の「書類」の節を参照してください。
4. **送信**（`submitListingClaim`）。2と3が必要です。連絡先の確認はまだ終わっていなくても構いません。モデレーターは送信済みの申請の一覧から作業するので、電話は送信の後になります。
5. **連絡先の確認**（申請者の `emailListingClaimContactCode` またはモデレーターの `startListingClaimCall`、その後に申請者の `confirmListingClaimContactCode`）。`draft` でも `pending` でも使えます。クリニックアプリでは、申請を送信した後にメールの送信ボタンが出ます。メールには申請者の名前と役職を記載するので、その入力が必要です。
6. **判定**（`decideListingClaim`）。承認には連絡先の確認が必要です。却下には理由が必要で、申請者にも表示されます。

状態の変更はすべて、元の状態を条件にした比較更新（compare-and-set）です。モデレーター2人、またはモデレーターと取り下げる申請者が、同時に成功することはありません。承認は1つのトランザクションで、`approved` にし、申請者の Auth0 `sub` で `owner` のメンバーシップを追加し、`facility_verifications` を書きます。

確認コードは `sha256("{claimId}:{code}")` として保存し、平文では保存もログ出力もせず、比較は定数時間で行います。5回間違えると、新しいコードをメールで送るか、モデレーターが新しく電話確認を始めるまでロックされます。どちらでも回数はリセットされます。ハッシュは確認が通ったとき、申請が判定または取り下げられたときに消します。

## 書類

申請者は書類を1点アップロードします。保険医療機関指定通知書、診療所開設届（または開設許可）の写し、クリニックを運営する医療法人の履歴事項全部証明書のいずれかです。患者のデータではありませんが、人の名前が書かれているため、開けるのはモデレーターだけです。

### 保存場所

| | |
| --- | --- |
| バケット | 東京リージョンの `findadoc-uploads-{account}`（`infra/lib/uploadsStack.ts`）。予約のアップロードやクリニックの画像と共用 |
| キー | `uploads/claim/{claimId}/{uploadId}.{pdf\|jpg\|png}`。どちらの id も UUID です。人の名前が入りうる元のファイル名はキーに含めません。キーを使う箇所ではすべて `isSafeClaimDocumentKey` で形を確認します。 |
| データベース | `listing_claims.document_object_key`、`document_content_type`、`document_kind`。ファイル自体は Postgres に保存しません。 |
| 暗号化 | 保存時は SSE-S3。バケットは HTTP を拒否します（`enforceSSL`） |
| アクセス | 公開アクセスはすべてブロックし、公開オブジェクトはありません。オブジェクト所有者を強制するので、オブジェクト ACL もありません。 |
| ローカル | `STORAGE_BACKEND` が未設定なら、API はローカルのアップロード用フォルダに保存し、`/dev-uploads/{key}` で配信します |

### アップロード

1. 申請ページは、依頼する前に形式（PDF、JPEG、PNG）とサイズ（最大8MB、`CLAIM_DOCUMENT_MAX_BYTES`。予約のアップロードと同じ上限）を確認します。
2. `createListingClaimDocumentUploadUrl` は、申請が呼び出した本人の下書きであることを確認し、形式とサイズをもう一度確認します。新しいキーへの署名付き PUT を返し、有効期間は15分です。S3 がコンテンツタイプと長さに署名するので、ブラウザは別の形式や大きなファイルを送れません。
3. ブラウザはファイルを S3 へ直接 PUT します。API がファイルの中身を受け取ることはありません。
4. `setListingClaimDocument` は、キーがこの申請のものか（`isClaimDocumentKeyFor`）、`HeadObject` でオブジェクトが存在しサイズが上限内かを確認してから、キー、書類の種類、コンテンツタイプを保存します。すでに書類があった場合、古いオブジェクトはその場で削除します。

### 閲覧

書類を読むのは `listingClaimDocumentUrl` だけで、`write:listing_claims` が必要です。有効期間5分の署名付き GET を返し、`Content-Disposition: inline` と中立的なファイル名（`claim-document.pdf`）を付けます。管理アプリは `noopener,noreferrer` で新しいタブに開きます。申請者は下書きのあいだ書類を差し替えられますが、もう一度ダウンロードすることはできず、クリニックアプリが書類を表示することもありません。

### 削除

| いつ | 削除するもの | 方法 |
| --- | --- | --- |
| 申請者が書類を差し替えたとき | API（`setListingClaimDocument`） | その場で `DeleteObject` |
| 申請者が申請を取り下げたとき | API（`withdrawListingClaim`） | その場で `DeleteObject` し、キーを消す |
| 申請の承認・却下から90日後 | `findadoc-booking-purge` Lambda（毎日。`src/listing/purge.ts` の `purgeListingData`） | オブジェクトを削除し、キーを消す |
| 90日間更新のない下書き | 同じパージ | オブジェクトを削除し、申請の行を削除する |
| アップロードされたが申請に付けられなかったファイル | S3 ライフサイクルルール `expire-claim-documents` | `uploads/claim/` 以下のすべてのオブジェクトを、アップロードから365日で期限切れにする |

パージはまずオブジェクトを削除し、S3 が成功を返してからデータベースのキーを消します。削除に失敗しても忘れられず、翌日にやり直します。1件でも削除に失敗すると Lambda の実行は失敗扱いになり、既存のパージのアラームが鳴ります。キーはどこにもログ出力しません。

IAM は最小限です。API のロールは `uploads/*` への `PutObject` と `GetObject`、`uploads/claim/*` への `DeleteObject` だけ。パージのロールは `uploads/booking/*` と `uploads/claim/*` への `DeleteObject` だけです。どちらかの権限が広がると `infra/test/uploadsStack.test.ts` が失敗します。

## 管理中の掲載情報の編集

`updateManagedListing` は、モデレーションと同じ `updateFacility` サービスを通してすぐに保存し、変更はすべて監査ログに残ります。対象は電話番号、ウェブサイト、患者向けメール、対応言語、提供している診療、支払い方法、診療時間、患者向けのお知らせ（英語と日本語の両方、またはどちらも空）です。

名称、所在地、地図のピンを使えば、掲載情報を別のクリニックへ移したり名前を変えたりできてしまいます。そのため `requestListingChange` は、これらを `listing_change_requests` に保存します。送信時にモデレーションと同じルールで検証します。モデレーターが管理アプリで承認します。オーナーが入力するのは自由記述の住所なので、所在地の変更ではモデレーターが市区町村も選びます。承認ではまず比較更新で `approved` にしてから施設を更新し、更新に失敗したら依頼を `pending` に戻します。

オーナーのロールは `clinic_memberships` から決まります。管理中の掲載情報のスタッフは、見ることはできても変更はできません。

## 医師

1. オーナーは、すでに施設に紐付いている医師をメールで招待します（`inviteProfessional`）。医師1人につき有効な招待は1つのクリニックのものだけで、ほかのクリニックには「別の医療機関が招待済み」と表示されます。
2. 誰かがクリニックアプリにログインすると、`listingAccessForContext`（`src/listing/access.ts`）が、確認済みメールに一致するクリニックと医師の招待を結び付けます。予約の招待と同じ仕組みです。
3. 医師は対応言語、専門分野、性別、患者へのメッセージをすぐに編集できます（`updateMyProfessionalProfile`）。
4. 医師は医籍登録番号と登録年を送ります（`submitMyLicense`）。全角数字も受け付けます。モデレーターが厚生労働省の医師等資格確認検索で確認し、確認済みか却下にします。番号と登録年は判定から30日後に消し、サイトには一切表示しません。
5. 氏名は免許と一致している必要があるため、変更はモデレーターに送ります（`requestMyProfileChange`）。

## 予約は別

予約の権限には、メンバーシップに加えて `booking_plans` の行が必要です（`src/booking/access.ts` の `bookingAccessFor`、および `src/booking/target.ts` の公開予約フォーム）。行を作れるのは管理者だけで、管理アプリの「予約を受け付ける」スイッチ（`setBookingPlan`）か、そこでクリニックのオーナーを招待したときです。そのため、掲載情報を申請したオーナーが予約設定を保存しても、予約（と課金）をオンにすることはできません。マイグレーションで、予約の設定済みだったクリニックにはすべてプランを付けました。

## API のアクセス制御

- `ListingAccess`（`src/listing/access.ts`）は、呼び出した人の `sub`、確認済みメール、掲載情報のメンバーシップ（`facility_verifications` のある施設でのメンバーシップ）、医師プロフィールの id を持ちます。リクエストごとに1回だけ作ります。
- 申請者、オーナー、医師のリゾルバーは `withAuthenticatedUser` で包み、サービスが本人のものかを確認します。他人の申請、クリニック、プロフィールは「見つからない」になります。
- モデレーターのリゾルバーは `withScope(Scope['write:listing_claims'])`、`setBookingPlan` は `write:clinic_memberships` を使います。すべてのフィールドは `__tests__/resolverScopes.test.ts` に載っています。

## 保存期間

| データ | 保存期間 |
| --- | --- |
| 申請の書類 | 差し替えや取り下げでその場で削除。それ以外は判定から90日。S3 には最長365日 |
| 更新のない下書き | 90日後に書類とともに削除 |
| 判定済み・取り下げ済みの申請の行 | 終了から2年 |
| 確認コードのハッシュ | 確認が通るか、申請が終了したときに消す |
| 医籍登録番号と登録年 | 判定から30日 |
| 変更の依頼（依頼した値、依頼者の `sub`、両方のメモ） | 判定から2年。取り下げたものは作成から2年 |

## コードの場所

| 領域 | ファイル |
| --- | --- |
| API のルール | `apps/server/src/listing/*.ts`、`apps/server/docs/listing-claims.md` |
| ストレージ | `apps/server/src/storage/claimDocumentStorage.ts`、`objectStorage.ts`、`infra/lib/uploadsStack.ts` |
| パージ | `apps/server/src/listing/purge.ts`、`apps/server/src/lambdaPurge.ts` |
| スキーマ | `apps/server/supabase/migrations/20261218090000_listing_claims.sql`、`apps/server/src/typeDefs/schema.graphql` |
| クリニックアプリ | `pages/claim/`、`pages/profile.vue`、`components/ClinicListingPanel.vue`、`ClinicListingChangeRequest.vue`、`ClinicDoctorsPanel.vue`、`utils/listingQuery.ts`、`utils/listingClaimSteps.ts` |
| 管理アプリ | `components/moderation/ModListingClaim*.vue`、`ModChangeRequest*.vue`、`ModLicenseChecks.vue`、`utils/listingVerification*.ts` |
| テスト | `apps/server/__tests__/listingClaims.test.ts`、クリニックアプリと管理アプリの `tests/vitest/unit/` のスペック、`infra/test/uploadsStack.test.ts` |

## テスト用クリニック

テスト用クリニックを使うと、実在のクリニックなしで、本番環境のダッシュボードと申請の流れを試せます。通常の施設の行に `is_test` を立てたもので（`20261218100000_test_listings.sql`）、必ず非表示です。そのため検索、ハブ、サイトマップなど、公開の一覧にはどれにも出ません。ほかの非表示のクリニックと違って申請でき、`getFacilityById` でも読めるので、申請リンクとダッシュボードが使えます。テスト用の医師（`hps.is_test`）も公開の医師一覧には出ず、ID では読めます。

作成と削除は `apps/server/utils/testClinics.ts` で行います。どのコマンドも `--write` がなければ試行のみです。本番では `--confirm-production` と operator ロールも必要です。

```bash
cd apps/server
pnpm db:prod --role operator node --loader ts-node/esm utils/testClinics.ts create --label William --phone +819012345678
pnpm db:prod --role operator node --loader ts-node/esm utils/testClinics.ts create --label William --phone +819012345678 --write --confirm-production
```

| コマンド | 内容 |
| --- | --- |
| `create --label <名前> --phone <番号> [--email <アドレス>] [--website <URL>]` | 港区の非表示のクリニック「Find a Doc テストクリニック（ラベル）」と、テスト用の医師1人を作ります。クリニックの ID、医師の ID、申請リンクを表示します。メールアドレスには確認コードが届き、電話番号はモデレーターがかける番号なので、テストする人のものにします。テストする人のメールと同じドメインのウェブサイトを入れると、メールで確認が通ります。 |
| `reset --facility <ID>` | 申請前の状態に戻します。申請、オーナーとスタッフ、確認の記録、変更依頼、医師の招待を削除します |
| `remove --facility <ID>` | クリニックとテスト用の医師を削除します |

`reset` と `remove` は `is_test` のないクリニックを断り、`is_test` のある医師だけに触れます。テスト用クリニックにアップロードした書類は、365日で消える S3 のルールまで残ります。API やアプリから `is_test` を変えることはできません。

予約のダッシュボードも試すときは、管理者が管理アプリでそのクリニックの「予約を受け付ける」をオンにします。

## まだないもの

- 申請の送信や判定をメールや Slack で知らせる仕組みはありません。モデレーターは一覧を見て作業します。
- 連絡先の確認はメールか電話で、SMS は使いません。
- 掲載のみのクリニックのオーナーは、まだスタッフを招待できません。チームのタブは予約を受けるクリニック用です。
- サイトにはまだ「クリニックが確認済み」のバッジを表示していません。

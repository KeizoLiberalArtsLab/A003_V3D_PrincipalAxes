# MATLAB慣性主軸解析：使い方マニュアル

更新日：2026年9月24日  
対象コード：run_principal_inertia.m（2ファイル入力・Downloads自動読み込み・欠損対応版）  
環境：MacのMATLAB／WindowsのVisual3D

## 1．毎回の操作は3ステップ

1. Visual3Dから出力した2つのtxtを、Macの「ダウンロード」に保存する。
2. MATLABで `run_principal_inertia` を実行する。
3. 出力された `PrincipalAxes_V3D.txt`（主軸端点）と、必要に応じて `PrincipalMoments_V3D.txt`（主慣性モーメント）をVisual3Dに取り込む。

ファイル選択画面や、Windowsの動作試行パスの手入力はありません。`COG.txt`から重心座標と取り込み先情報の両方を読みます。`V3D_COG_reference.txt`は不要です。

## 2．初回の準備

最新版の `run_principal_inertia.m` をMacに保存します。MATLABの「現在のフォルダー」を、そのコードを置いたフォルダーに設定してください。以前の4本のコードは不要です。

コード自体はダウンロード以外に置いても構いません。入力は自動でMacユーザーのDownloadsを読みます。今回の環境では `/Users/k/Downloads` です。

同じ名前の旧コードが別の場所にある場合は、MATLABで次を実行して、使用されるコードの場所を確認できます。

```matlab
which run_principal_inertia
```

## 3．Visual3Dから入力データを準備

対象CMZを開き、解析する動作試行1つだけを処理対象にします。配布済みの `PL156_Compute_Inertia_COG_VLAB.v3sで、次の2ファイルを出力します。

|ファイル名（変更しない）|用途|
|---|---|
|InertiaTensor.txt|全体COGまわりの慣性テンソル9成分。LAB座標系|
|COG.txt|同じモデル全体のCOG位置（LAB座標、m）と、取り込み先の試行パス・文字コード|

パイプラインの保存先は `Z:\` に設定されています。MacのDownloadsへ対応するかどうかは共有ドライブの設定によります。別の場所に出力された場合は、この2ファイルをMacのDownloadsへコピーしてください。

最終的に次の配置にします。

```text
/Users/k/Downloads/
    InertiaTensor.txt
    COG.txt
```

2ファイルは必ず同じ試行のものに揃えてください。試行を変更した場合は2つとも更新します。名前に「(1)」などが付いたファイルは自動読み込みされません。

### 入力条件

- Visual3D標準のタブ区切りtxt、5行ヘッダー付き。
- 1試行分の全フレームで、Frameが1から連続すること。
- 慣性テンソルとCOGのフレーム・試行が一致すること。
- 慣性テンソルとCOGはどちらもLAB座標系を使用すること。
- 身体＋用具をモデルに含める場合、テンソルとCOGで同じモデル全体を対象にすること。
- COG.txtのヘッダーと文字コードは変更しないこと。今回の日本語パスのCP932は、そのまま出力へ引き継ぎます。

パイプラインではVLAB軸まわりの慣性モーメントも計算しますが、MATLABへ渡すInertia_TensorはLAB座標系のものです。

## 4．MATLABを実行

コマンドウィンドウで次を実行します。

```matlab
run_principal_inertia
```

入力ファイルや保存先を選ぶ操作はありません。次の処理が自動で進みます。

1. 入力ファイルとフレームの対応を確認。
2. 有効フレームごとにテンソルを固有値分解。
3. 主慣性モーメントを小さい順に並べ、主軸の符号を前フレームに合わせる。
4. 品質確認結果を保存し、最初の有効フレームの結果を画面表示。
5. COGを中心とする主軸の両端点を作成。
6. 全フレームを維持したVisual3D取り込み用txtを作成。
7. 主慣性モーメントのグラフを表示。

必要なファイルがなければ、エラーに不足ファイルのパスが表示されます。

## 5．出力フォルダーとファイル

MacのDownloads内に、実行日時を付けた新規フォルダーを作成します。

```text
Downloads/
    PrincipalInertia_20260924_153000/
        PrincipalMoments.txt
        PrincipalAxes_LAB.txt
        QualityChecks.txt
        PrincipalInertia.mat
        PrincipalAxisEndpoints_LAB.txt
        PrincipalAxes_V3D.txt
        PrincipalMoments_V3D.txt
```

上記日時は例です。同名フォルダーがある場合は番号を付け、過去の結果を上書きしません。MATLABの `COMPLETE:` の後に保存先が表示されます。

|出力ファイル|意味|
|---|---|
|PrincipalMoments.txt|Frame、J1、J2、J3。主慣性モーメントは小さい順|
|PrincipalAxes_LAB.txt|各主軸のXYZ成分。v1はJ1、v2はJ2、v3はJ3に対応|
|QualityChecks.txt|フレームごとの有効性、固有値の接近、主軸変化、計算誤差|
|PrincipalInertia.mat|MATLAB内で再利用する配列・品質結果・設定等|
|PrincipalAxisEndpoints_LAB.txt|COGと6端点のLAB位置座標|
|PrincipalAxes_V3D.txt|Visual3Dへ取り込む7ターゲットのデータ|
|PrincipalMoments_V3D.txt|Visual3Dへ取り込む主慣性モーメント3成分|

**Visual3D用は末尾が `_V3D.txt` の2ファイルです。** `PrincipalMoments.txt`は確認用の表なので、そのまま取り込まず、`PrincipalMoments_V3D.txt`を使用してください。

## 6．Visual3Dへ戻す

対象試行が入ったCMZを開きます。PrincipalAxes_V3D.txtをWindowsから見える場所へ置いて、次を実行します。

```text
Import_Data_From_Ascii_File
/FILE_NAME=Z:\PrincipalAxes_V3D.txt
;
```

この例ではtxtをZドライブ直下に置きます。日時付き出力フォルダーに保存されたファイルを直接使う場合は、FILE_NAMEをそのWindows側のパスに変更してください。ファイル選択画面を使う既存の取り込みコマンドでも構いません。

取り込みログの `Imported Signal` を確認します。TARGET → ORIGINALに次の7ターゲットが作成されます。

|信号名|意味|
|---|---|
|PA_COG|全体COG|
|PA1_P / PA1_M|最小主慣性モーメントに対応する第1主軸の両端|
|PA2_P / PA2_M|中間の主慣性モーメントに対応する第2主軸の両端|
|PA3_P / PA3_M|最大主慣性モーメントに対応する第3主軸の両端|

端点同士を線で結ぶ設定はVisual3D側で行います。

### 主慣性モーメントを取り込む

主慣性モーメントをVisual3Dでグラフ化したい場合は、次も実行します。

```text
Import_Data_From_Ascii_File
/FILE_NAME=Z:\PrincipalMoments_V3D.txt
;
```

取り込み先は `DERIVED::INERTIA_PRINCIPAL::PrincipalMoments` です。

|成分|内容|
|---|---|
|X|J1：最小主慣性モーメント|
|Y|J2：中間主慣性モーメント|
|Z|J3：最大主慣性モーメント|

XYZは格納先の成分名です。LABまたはVLABのXYZ軸まわりの慣性モーメントを意味しません。レポートでは、この信号の各成分を選択してグラフ化します。主慣性モーメントの単位は入力の単位を引き継ぎます。


## 7．欠損フレームの扱い

欠損があってもフレームは削除しません。フレーム番号の振り直し、欠損の補間、直前の姿勢のコピーも行いません。

- テンソルが無効なフレーム：主慣性モーメント・主軸をNaNとして保存。
- COGが無効なフレーム：COG座標をNaNとして保存。
- 主軸またはCOGが無効なフレーム：6端点をNaNとして保存。
- Visual3D用データ：無効なターゲットはXYZを出力用の0、残差Rを−1とする。有効なターゲットはR=0。

`PrincipalMoments_V3D.txt`では、無効フレームの主慣性モーメントを空欄で出力します。ターゲットと異なりR成分はありません。取り込み後の欠損区間の扱いも確認してください。

無効時のXYZ=0は原点での測定値ではありません。R=−1と組み合わせた無効表示です。COGが有効で主軸だけ無効の場合、PA_COGだけは有効として出力します。

今回のゴルフデータでは、全3,084フレームのうち1～2,750が有効で、2,751～3,084の334フレームが欠損でした。MATLAB出力でこの処理を確認済みです。Visual3Dで欠損区間が非表示になることは画面でも確認してください。

## 8．品質結果の確認

|項目|読み方|
|---|---|
|Valid / Status|テンソル計算の有効性と無効理由|
|COGValid|COG位置が有効か|
|DisplayValid|主軸とCOGの両方が有効か|
|RelativeReconstructionError|固有値・主軸から元のテンソルを復元した相対誤差|
|OrthogonalityError|主軸3本の直交性の誤差|
|NearDegenerate|隣り合う固有値の差／最大固有値が1%未満|
|StepAngle1_deg～3_deg|前の連続する有効フレームからの主軸方向の変化|
|LargeAxisStep|いずれかの主軸変化が30°を超えたか|

1%と30°は診断用のしきい値です。身体モデルの測定精度を保証する基準ではありません。区間先頭のStepAngleがNaNなのは比較する前フレームがないためです。

### 第2・第3主軸の急変

固有値が接近すると、対応する主軸方向が大きく変わることがあります。今回のゴルフデータでは2,350・2,351フレームにこの現象がありました。端点の急変を身体の急回転と解釈しないでください。

**現行コードは接近区間に警告を記録しますが、その区間を自動非表示にする処理や平滑化は行っていません。** DisplayValidがtrueでも、主軸方向の解釈が安定とは限りません。

符号調整はvと−vの反転を抑えるもので、固有値が接近する際の軸の不確かさを取り除くものではありません。主軸番号は固有値の順位であり、解剖学的な軸の固定ラベルではありません。

## 9．表示する軸の長さを変更する場合

コード冒頭の次の値を変更します。

```matlab
axisHalfLength = 0.5;
```

単位はmです。この設定ではCOGから±0.5 m、全長1 mです。全長0.6 mにする場合は0.3に変更し、再実行します。

表示長は主慣性モーメントの大きさを示すものではありません。主慣性モーメントの単位は入力の単位をそのまま引き継ぎ、主軸ベクトルは無次元です。

## 10．困ったとき

|症状|対応|
|---|---|
|入力の選択画面が出る|旧版を実行している可能性。whichコマンドで確認|
|Required input file not found|Downloadsに指定の2ファイルがあるか、ファイル名を確認|
|フレームやFile列が一致しない|同じ試行の2ファイルを出力し直す|
|Unexpected numeric column count等|1試行・指定信号だけを標準ASCIIで出力したか確認|
|All Signal Owners were Invalid|取り込み先試行からCOG.txtを出力し直し、MATLABを再実行。ヘッダーと文字コードは変えない|
|主軸端点が急に動く|QualityChecksのNearDegenerateとStepAngleを確認|
|後半の主軸が消える|欠損区間か確認。元のマーカーのラベリング・追跡状態やセグメント姿勢を調べる|

解析を保存するときは、出力フォルダーに加え、そのときの入力2ファイルと使用したコードも保管してください。Downloadsの入力は次の試行で置き換わるためです。

## 11．確認済みの範囲

欠損対応版のMATLAB結果について、全フレーム保持、主軸と端点の対応、無効残差、試行パスの一致を確認し、Visual3Dの取り込みログでも成功を確認しました。今回の2ファイル入力への変更では、COG.txtから取り込み先情報を読み込むように修正し、計算・出力処理が維持されていることをコード差分で確認しました。2ファイル入力版そのもののMATLAB実行、およびPrincipalMoments_V3D.txtのVisual3D取り込みは未確認です。

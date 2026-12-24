const safeAsset=/^pinoria\/world\/uploads\/[0-9a-f]{64}\.(png|gif|webm)$/;
export function assetUrl(asset:unknown):string|null{return typeof asset==="string"&&safeAsset.test(asset)?"https://assets.pinohouse.art/"+asset:null}

// Existing database identifiers are retained so historical posts need no rewrite.
export const communityCategories={
 pricing:{label:'合作與報價',description:'討論品牌合作、報酬、合作條件、協商與品牌經驗。'},
 event:{label:'活動與機會',description:'發現創作者活動、品牌活動與合作機會。'},
 create_together:{label:'一起創作',description:'找人一起參加活動、互拍或合作製作內容。'},
 experience:{label:'活動經驗',description:'分享參加活動後的經驗、收穫與回顧。'}
}
export const communityCategoryLabels=Object.fromEntries(Object.entries(communityCategories).map(([key,value])=>[key,value.label]))

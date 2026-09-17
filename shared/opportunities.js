export const collaborationNeeds={company:'找同行',shoot:'找互拍',create:'找共同創作',ideas:'交流點子'}
export const contributionKinds={discussion:'一般討論',idea:'創意提案',partner:'找夥伴',result:'作品與心得'}
export const participationGoals={portfolio:'完成作品集',experiment:'嘗試新的內容形式',co_create:'互拍或共同創作',relationships:'建立品牌或創作者關係'}
export const achievementOptions={unknown:'尚未確認',yes:'有',partial:'部分達成',no:'沒有'}
export const returnOptions={unknown:'尚未決定',yes:'願意',conditional:'條件調整後願意',no:'不願意'}
export const emptyCreativeReview=()=>({completed_work:'unknown',found_partner:'unknown',creative_space:'unknown',would_return:'unknown',work_url:'',lesson:''})
// Goals deliberately do not feed into scoreDeals or change monetary thresholds.
export function personalQuoteContext(deal,rules=[]){
 const rule=rules.find(r=>r.content_format===deal.content_format&&r.currency===deal.proposed_currency)
 return {amount:deal.proposed_amount??null,currency:deal.proposed_currency||'',target:rule?.target_price??null,minimum:rule?.min_acceptable??null,belowMinimum:deal.proposed_amount!=null&&rule?.min_acceptable!=null&&deal.proposed_amount<rule.min_acceptable}
}

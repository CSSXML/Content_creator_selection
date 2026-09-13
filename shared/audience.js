export const ageBands=['15-25','26-35','36-45','46-55','56-65','66-75','76-85']
export function audienceText(groups){return [['male','男性'],['female','女性']].filter(([key])=>groups?.[key]?.length).map(([key,label])=>`${label} ${groups[key].join('、')} 歲`).join('；')}

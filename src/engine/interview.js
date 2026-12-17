import { clamp } from '../utils';

// Shared offered-choice validation and effects for legacy and annual paths.
export function interviewChoice(article, option) {
  if (article?.type !== 'interview' || article.answered || !option) return null;
  return article.options?.find(choice => choice && typeof choice.text === 'string'
    && Number.isFinite(choice.popMod) && Number.isFinite(choice.moraleMod)
    && choice.text === option.text && choice.popMod === option.popMod && choice.moraleMod === option.moraleMod) ?? null;
}
export function applyInterviewAnswer(world, newsId, option) {
  const choice=interviewChoice(world.news.find(n=>n.id===newsId),option);
  if(!choice||!world.teams.some(t=>t.id===world.myId))return world;
  return {...world,teams:world.teams.map(team=>team.id===world.myId?{...team,
    popularity:clamp((team.popularity||50)+choice.popMod,0,100),
    players:team.players.map(player=>({...player,morale:clamp((player.morale||60)+choice.moraleMod,0,100)}))}:team),
    news:world.news.map(n=>n.id===newsId?{...n,answered:true}:n)};
}

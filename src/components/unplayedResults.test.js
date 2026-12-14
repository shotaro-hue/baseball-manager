import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import {ResultScreen} from './ResultScreen';
import {BatchResultScreen} from './BatchResult';
import {DashboardOverview} from './DashboardOverview';
import {FinanceTab} from './tabs/FinanceTab';
import {startClubFinance,applyClubGameFinance} from '../engine/clubFinance';
const team={id:0,name:'ホーム',short:'H',players:[],farm:[],wins:0,losses:0,draws:0,rf:0,ra:0,league:'セ',lineup:[],rotation:[],budget:1000};
const opp={...team,id:1,name:'ビジター',short:'V'};
const result={outcome:'no-contest',won:false,drew:false,score:{my:null,opp:null},unavailable:[{teamId:0,reasons:['捕手不足']},{teamId:1,reasons:['先発不足']}],gameNo:1,oppTeam:opp};
it('renders an explicit no-contest without fabricated innings or personal records and preserves the AS route',()=>{
 const html=renderToStaticMarkup(React.createElement(ResultScreen,{gsResult:result,myTeam:team,oppTeam:opp,teams:[team,opp],onViewAllStar:()=>{}}));
 expect(html).toContain('双方不成立（日程消化・勝敗なし）');expect(html).toContain('ホーム：捕手不足');expect(html).toContain('ビジター：先発不足');
 expect(html).toContain('オールスター結果を見る');expect(html).toContain('—');
 expect(html).not.toContain('イニングスコア');expect(html).not.toContain('打者成績');expect(html).not.toContain('引き分け');
});
it('keeps no-contests out of batch W/L/D and displays the unavailable reason',()=>{
 const html=renderToStaticMarkup(React.createElement(BatchResultScreen,{results:[result],myTeam:team,isBatchProcessing:false}));
 expect(html).toContain('0勝 0敗 0分');expect(html).toContain('双方不成立 1日程');expect(html).toContain('捕手不足');expect(html).not.toContain('勝敗未確認 1試合');
});
it('does not count a no-contest as a recent loss in the expanded dashboard',()=>{
 const html=renderToStaticMarkup(React.createElement(DashboardOverview,{myTeam:team,teams:[team,opp],schedule:[],gameDay:2,recentResults:[result],faPool:[]}));
 expect(html).toContain('Recent 0-0');
});
it.each([true,false])('labels financial posted rounds without claiming an unplayed game was held (played=%s)',played=>{
 const club=applyClubGameFinance(startClubFinance({...team,popularity:50,stadiumLevel:0,coaches:[]},2026),{year:2026,gameDay:1,isHomeTeam:true,played});
 const html=renderToStaticMarkup(React.createElement(FinanceTab,{team:club,schedule:[]}));
 expect(html).toContain(played?'実施1試合の実績':'消化1日程の計上実績');
 expect(html).not.toContain(played?'消化1日程':'実施1試合');
});

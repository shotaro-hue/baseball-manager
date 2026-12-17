

// Policy v1 is the immutable #581 purchase/contract definition. Never edit it
// when tuning current settings: add a new version and switch issuance instead.
// Missing versions in #581 receipts mean v1, without rewriting the old save.
export const COACH_POLICY_VERSION = 1;
const rolesV1 = Object.freeze({ batting: ['打撃コーチ','🏏'], pitching: ['投手コーチ','⚾'],
  defense: ['守備コーチ','🧤'], running: ['走塁コーチ','🏃'], mental: ['メンタルコーチ','🧠'] });
const labelsV1 = Object.freeze(['平凡','経験豊富','一流','レジェンド']);
const bonusesV1 = Object.freeze([1,2,3,5]);
export function coachPolicyVersion(version) {
  if (version !== undefined && version !== 1) throw Error('未対応のコーチ契約policyです。');
  return 1;
}
export const COACH_ANNUAL_SALARIES = Object.freeze([800, 1200, 1800, 3000]);
export const isAnnualCoachContract = c => c?.kind === 'specialist-coach';
export function coachTerms(role, grade, version = COACH_POLICY_VERSION) {
  coachPolicyVersion(version);
  if (!Object.hasOwn(rolesV1, role) || !Number.isInteger(grade) || grade < 1 || grade > 4)
    throw Error('コーチの職種・グレードを確認してください。');
  const [typeName, emoji] = rolesV1[role];
  return { annualSalaryManYen: COACH_ANNUAL_SALARIES[grade - 1],
    coach: { type: role, typeName, emoji, grade, label: labelsV1[grade - 1], bonus: bonusesV1[grade - 1] } };
}
export const activeCoaches = (team, season) => (team.coaches ?? []).filter(c =>
  c.staffContractVersion !== 1 || season === undefined || c.season === season);
export function projectCoachTeams(teams, contracts, season) {
  return teams.map(t => {
    const managed = contracts.filter(c => isAnnualCoachContract(c) && c.teamId === t.id);
    if (!managed.length) return t; // Preserve unconverted annual/legacy staff.
    return { ...t, coaches: managed.filter(c => c.season === season && !c.endedBy).map(c => ({ ...c.coach,
      id: c.coachId, staffContractVersion: 1, staffContractId: c.id, season: c.season, salary: c.annualSalaryManYen })) };
  });
}

// The v1 deterministic name vocabulary/order and full-width separator are saved terms.
const LAST_NAMES = Object.freeze([
  "田中","佐藤","鈴木","山田","中村","小林","加藤","吉田","山口","松本",
  "井上","木村","林","斎藤","清水","山崎","阿部","森","石川","中島",
  "伊藤","渡辺","高橋","坂本","菊池","前田","柳田","山本","青木","岡本",
  "内川","丸","西川","浅村","源田","中田","近藤","牧","村上","大山",
  "宮崎","千賀","岸","佐野","糸井","菅野","上沢","伊藤大",
  "川端","小園","辰己","森下","今永","高梨","桑原","藤井","古田","稲葉",
  "秋山","福留","長谷川","平野","遠藤","藤本","松井","山川","金子","関口",
  "河村","黒田","白石","武田","野村","森本","早川","宮本","安田","長尾",
]);
const FIRST_NAMES = Object.freeze([
  "翔","大輝","拓海","健太","勇人","蓮","颯太","陽斗","大和","優斗",
  "航","悠","凌","蒼","瞬","奏太","翼","湊","律","晴",
  "剛","巧","力","豪","賢","智","猛","諒","奨","将",
  "哲","武","亮","純","康","雄","和","信","正","仁",
  "光","明","司","貴","誠","宏","隆","進","敦","充",
  "颯","海斗","蒼空","新","志温","結翔","陽向","一樹","陸斗","悠真",
  "結人","蒼士","京介","雄大","優真","颯真","岳","健吾","浩介","慶太",
  "一真","隼人","修平","拓真","昌平","悠生","岳人","玲央","直樹","雅人",
]);

export function coachName(context, version = COACH_POLICY_VERSION) {
  coachPolicyVersion(version);
  return `${LAST_NAMES[Math.floor(context.random() * LAST_NAMES.length)]}　${FIRST_NAMES[Math.floor(context.random() * FIRST_NAMES.length)]}`;
}

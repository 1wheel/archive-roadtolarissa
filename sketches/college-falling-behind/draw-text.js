// Papers / sources list and the methods + verification note.
var PAPERS = [
  {t: 'IPUMS harmonized occupation codes (OCC2010)', a: 'IPUMS, University of Minnesota', u: 'https://usa.ipums.org/usa-action/variables/OCC2010',
   s: 'The Times used IPUMS’s standardized occupations to line up census codes across years. The 2010 scheme has 539 codes; 68 changed between the 2002 and 2010 schemes, 38 of them with more than one parent code, and each new code goes to the parent that supplied most of its workers. We applied the published IPUMS crosswalks to the raw Census files instead of an IPUMS extract.'},
  {t: 'Education and training by occupation (Employment Projections, Table 5.4)', a: 'Bureau of Labor Statistics, 2025', u: 'https://www.bls.gov/emp/tables/education-and-training-by-occupation.htm',
   s: 'The source for whether a job requires a degree. 290 of 831 occupations (35 percent, 30 percent of jobs) list a bachelor’s or more for entry. Requirement and attainment diverge: degree-required jobs average 82 percent college grads, while some non-degree jobs, like tutors and detectives, are mostly grads.'},
  {t: 'Revolution and Rebellion in the Early Modern World', a: 'Jack A. Goldstone, 1991', u: 'https://www.routledge.com/Revolution-and-Rebellion-in-the-Early-Modern-World-Population-Change-and-State-Breakdown-in-England-France-Turkey-and-China1600-1850-25th-An/Goldstone/p/book/9781138222120', ctx: 'Goldstone is quoted, the book is not cited',
   s: 'Finds that the major revolutions and rebellions of 1500–1900 in Europe, the Ottoman Empire and China followed half a century of population growth, through falling real wages, state fiscal strain and more elite aspirants than elite positions. Its final chapter forecast polarized incomes and stagnant wages for the post-baby-boom United States.'},
  {t: 'Monitoring the Future panel study', a: 'Justin Jager et al., University of Michigan', u: 'https://monitoringthefuture.org/', ctx: 'unpublished analysis for the Times',
   s: 'The share of college grads aged 25–30 who said they had enough money was stable from the late 1980s until the pandemic; afterward the share saying they seldom or never had enough rose about 25 percent (relative, base level not given). The series has not been released, so it can’t be checked.'},
  {t: 'Fox News Poll: getting ahead, holding steady or falling behind', a: 'Beacon Research and Shaw & Company, 2018–2026', u: 'https://www.foxnews.com/official-polls/fox-news-poll-archive',
   s: 'Among college-grad voters, 35 percent said they were falling behind in September 2026, matching the article. Public releases give 2018 numbers only for white college grads (16 percent in February 2018), and most of the rise came in the 2021–22 inflation surge.'},
  {t: 'Times/Siena poll on affordability, January 2026', a: 'New York Times / Siena; Nate Cohn', u: 'https://www.nytimes.com/2026/01/28/upshot/poll-affordability-housing-prices.html',
   s: '41 percent of voters with a bachelor’s degree said they can’t afford the life they feel they should, against 57 percent of non-grads and 75 percent of 18-to-29-year-olds. Grads are far less likely to call groceries or utilities unaffordable but close to non-grads on housing and education.'},
  {t: 'Top 10% of earners drive nearly half of consumer spending', a: 'Moody’s Analytics (Mark Zandi) for the Wall Street Journal, 2025', u: 'https://www.wsj.com/economy/consumers/us-economy-strength-rich-spending-2c34a571',
   s: 'Moody’s estimated the top 10 percent of earners made 49.7 percent of spending in late 2024, up from about 36 percent three decades earlier, later revised to 45.8 percent. The level is disputed: the BLS Consumer Expenditure Survey puts it near 23 percent and a 2026 Fed note at 21–28 percent.'},
  {t: 'The Lost Generation? Labor Market Outcomes for Post Great Recession Entrants', a: 'Jesse Rothstein, NBER WP 27516 (2020); JHR 2023', u: 'https://doi.org/10.3368/jhr.58.5.0920-11206R1', ctx: 'context: Rothstein is quoted, this paper is not cited',
   s: 'Employment rates of new college-grad cohorts break downward starting with those entering around 2005, before the Great Recession, and the 2017 entrants sit about 5 points below the earlier trend. Recession scarring explains only part of the drop, and wages show no comparable decline.'},
  {t: 'Modeling Social Pressures Toward Political Instability', a: 'Peter Turchin, Cliodynamics 4(2), 2013; also Nature 2010', u: 'https://doi.org/10.21237/C7clio4221333', ctx: 'Turchin is quoted, no paper is cited',
   s: 'Turchin’s “elite overproduction” model: real wages relative to GDP per capita fell after about 1980 while the number of elite aspirants rose, pushing a political stress index up from 1980 and faster after 2000. Elites are defined by wealth in the model; college grads enter only as “aspirant elites” in the text.'},
  {t: 'Median sales price of new houses sold (MSPUS)', a: 'Census Bureau and HUD, via FRED', u: 'https://fred.stlouisfed.org/series/MSPUS',
   s: 'The article’s “about $100,000 since the pandemic” holds in nominal terms: $329,000 in early 2020 against a $442,600 peak at the end of 2022. The latest quarter, 2026Q3, is $393,300, and adjusted for inflation it is below the pre-pandemic level.'},
  {t: 'They Used to Be Ahead in the American Economy. Now They’ve Fallen Behind.', a: 'Badger, Gebeloff and Bhatia, NYT Upshot, 2024', u: 'https://www.nytimes.com/interactive/2024/10/26/upshot/census-relative-income.html',
   s: 'The blue-collar version of the same comparison, 1980 to 2022: white men without a degree went from 7 percent above the average full-time worker to below it, and factory foremen, machinists and welders fell while programmers, pharmacists and nurses rose.'},
  {t: 'College wage premium, average', a: 'Economic Policy Institute, State of Working America Data Library', u: 'https://data.epi.org/wage_gaps/hourly_wage_premium_college/line/year/national/wage_premium_mean_reg_college/gender', ctx: 'not cited by the article; the gray line in the premium chart',
   s: 'EPI’s regression-adjusted hourly wage premium of four-year college grads over otherwise similar high school grads, from its CPS extracts. Our rebuild of the spec tracks it closely; the premium rose from about 30 percent around 1980 to a peak above 60 percent and has eased since 2022.'},
  {t: 'Chained CPI (C-CPI-U)', a: 'Bureau of Labor Statistics', u: 'https://www.bls.gov/cpi/additional-resources/chained-cpi-questions-and-answers.htm',
   s: 'Used for the article’s 2025 dollars. It rises about 0.2 points a year less than the regular CPI, so 2000 dollars are multiplied by 1.75 rather than 1.87. Percentile ranks don’t depend on it.'},
  {t: 'Teacher pay penalty series', a: 'Sylvia Allegretto and Lawrence Mishel, Economic Policy Institute (2019 method; 2025 update)', u: 'https://www.epi.org/publication/the-teacher-pay-penalty-reached-a-record-high-in-2024-three-decades-of-leaving-public-school-teachers-behind/', ctx: 'not cited by the article; source of the pay-gap chart’s method',
   s: 'Public school teachers earned 26.9 percent less per week than other college grads in 2024, after controls, up from about 12 percent in 2000; the gap is larger for men. Our replication on the same CPS extracts matches within 0.4 points on average since 1996.'},
]

var VERIFY = [
  ['Doctors and dentists', .9689, .9648, .9635, .9591],
  ['Lawyers', .9215, .9071, .9158, .9008],
  ['Software developers', .8559, .8679, .8492, .8619],
  ['Finance', .8633, .8371, .8574, .8317],
  ['Teachers', .6678, .5434, .6656, .5450],
  ['Counselors', .5976, .5191, .5956, .5222],
  ['Librarians', .6596, .5549, .6552, .5564],
  ['Education administrators', .8173, .7254, .8108, .7230],
  ['Retail supervisors', .6363, .5683, .6370, .5734],
  ['Security guards', .5118, .4013, .5193, .4061],
  ['Customer service reps', .5309, .4640, .5278, .4642],
  ['Restaurant workers', .3162, .2445, .3198, .2495],
]

window.drawText = function(){
  var p = d3.select('.c-papers .papers').html('').appendMany('div.paper', PAPERS)
  p.append('div.p-title').html(d => '<a href="' + d.u + '">' + esc(d.t) + '</a>')
  p.append('div.p-by').html(d => esc(d.a) + (d.ctx ? ' · <i>' + esc(d.ctx) + '</i>' : ''))
  p.append('div.p-sum').text(d => d.s)

  var m = d3.select('.c-methods .methods').html('')
  m.append('p').html('Full-time means age 16+, employed, usually working 35+ hours, with positive earnings. Ranks use weekly earnings (annual earnings divided by weeks worked), weighted, among all full-time workers in the period; the article only says “earnings,” and weekly is the version that reproduces its teacher numbers. College means a bachelor’s or more. Occupations need 200 sampled grads in each period (319 kept); in the gender chart each sex needs 50. The named groups below (finance, software, restaurant workers, teachers) are our best-fitting guesses at the Times’s groupings; the dots above are plain OCC2010 categories.')

  m.append('div.tbl-wrap').append('table.verify').html(
    '<tr><th></th><th colspan=2>NYT</th><th colspan=2>ours</th></tr>' +
    '<tr><th></th><th>2000</th><th>2024</th><th>2000</th><th>2024</th></tr>' +
    VERIFY.map(d => '<tr><td>' + d[0] + '</td>' + d.slice(1).map(v => '<td>' + (v*100).toFixed(1) + '</td>').join('') + '</tr>').join(''))

  m.append('ul.gaps').html([
    'All twelve named occupations land within 0.8 points of the article’s percentiles. Doctors, lawyers, software and finance run about 0.6 points low in both years; the cause is unresolved. Top-coding is ruled out: top-coded earners all sit above the 96th percentile, so it can’t move these medians.',
    'The 2000 full-time universe matches the article’s ventile counts (103.5M), but 2024 comes out 3.5 percent larger (129.3M vs 124.9M) with no filter that fixes both years. Percentiles are relative, so the medians still match.',
    'The article’s “more than 20 million grads in jobs that don’t require a degree, 1 in 6 full-time workers” comes out at 16.6M (12.9%) in the ACS, or 17.4M with the occupation-level rule the CPS chart uses, but 21.2M (16.1%) in the 2025 CPS, which counts self-employed grads too; this suggests the Times used the CPS here (inference).',
    'Local teacher ranks match the article’s metro graphic: 74.9th percentile in Bakersfield (article: about 75th) and 43.8th in San Jose (graphic: 43).',
    'The map ranks each place’s full-time workers against each other (local) or uses the national ranks (all US). Metros are 2013 CBSAs, the definition behind IPUMS’s MET2013 and the Times’s metro sheet; each census area (PUMA) goes whole to the metro holding most of its population, using the Census 2000 PUMA equivalency files and Geocorr 2022 for the 2020 areas. Metros need 50 sampled teachers with a degree in each period (354 kept). Against the Times’s 221-metro sheet, local ranks of all teachers (any degree, including “other teachers”) correlate at 0.94 (2000) and 0.96 (2024) and differ by 2 points on average; college shares match within half a point. Teachers with a degree, shown here, rank 3 to 5 points higher than all teachers.',
    'Some dots mix real change with recoding: where a job’s full-time workforce grew more than 2.5 times or shrank below 0.4, or the job was split or merged in the 2018 codes (other managers, business operations specialists, programmers and software developers, other physical scientists, health practitioner support techs), the tooltip says so. Computer operators, gaming supervisors, gaming managers and railroad conductors have no 2018 code and are left out.',
    'The CPS charts use EPI’s extracts of the outgoing rotation groups, which have no self-employed earnings. Today’s BLS degree requirements are applied to every year in the non-degree chart; dashed lines mark occupation coding breaks.',
  ].map(d => '<li>' + d + '</li>').join(''))

  m.append('p.sources').html('Data: <a href="data/occupations.json">occupations.json</a>, <a href="data/occupations-gender.json">occupations-gender.json</a>, <a href="data/teachers.json">teachers.json</a>, <a href="data/metro-teachers.json">metro-teachers.json</a>, <a href="data/geo-teachers.json">geo-teachers.json</a>, <a href="data/college-premium.json">college-premium.json</a>, <a href="data/teacher-penalty.json">teacher-penalty.json</a>, <a href="data/grad-percentile.json">grad-percentile.json</a>, <a href="data/grad-ventiles.json">grad-ventiles.json</a>, <a href="data/nondegree-jobs.json">nondegree-jobs.json</a>. Sources: 2000 census 5% PUMS and ACS 2020–24 PUMS (Census Bureau), EPI CPS-ORG extracts 1979–2026, BLS Employment Projections 2025, IPUMS crosswalks.')
}

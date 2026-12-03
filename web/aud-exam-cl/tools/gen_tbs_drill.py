"""Generates data/tbs_drill.js: 7 hard simulations (ADA, assertions, further audit procedures).
All numeric answers are computed from the exhibit data below, so exhibits and keys cannot drift."""
import json, pathlib
from datetime import date

def money(x): return f"{x:,.0f}"
def tbl(head, rows, num_cols=()):
    h = "<table><tr>" + "".join(f"<th{' class=\"num\"' if i in num_cols else ''}>{c}</th>" for i, c in enumerate(head)) + "</tr>"
    for r in rows:
        h += "<tr>" + "".join(f"<td{' class=\"num\"' if i in num_cols else ''}>{c}</td>" for i, c in enumerate(r)) + "</tr>"
    return h + "</table>"


def svg_bars(title, cats, series, ymax, ylab="", ystep=None, vline=None, note="", w=640, h=280, pct=False):
    """Grouped bar chart as inline SVG (renders in the exam and in the emailed report)."""
    L, R, T, B = 58, 12, 34, 52
    pw, ph = w - L - R, h - T - B
    n, k = len(cats), len(series)
    gw = pw / n; bw = gw * 0.78 / k
    ystep = ystep or ymax / 5
    o = [f'<svg viewBox="0 0 {w} {h}" width="100%" style="max-width:{w}px;font-family:Arial,sans-serif;font-size:11px" role="img" aria-label="{title}">',
         f'<text x="{w/2}" y="16" text-anchor="middle" font-weight="bold" font-size="13" fill="#13294b">{title}</text>']
    v = 0
    while v <= ymax + 1e-9:
        y = T + ph - v / ymax * ph
        o.append(f'<line x1="{L}" y1="{y:.1f}" x2="{w-R}" y2="{y:.1f}" stroke="#e3e8ef"/>')
        lab = (f"{v:.0f}%" if pct else f"{v:,.0f}")
        o.append(f'<text x="{L-6}" y="{y+4:.1f}" text-anchor="end" fill="#5b6876">{lab}</text>')
        v += ystep
    if ylab: o.append(f'<text x="14" y="{T+ph/2}" transform="rotate(-90 14 {T+ph/2})" text-anchor="middle" fill="#5b6876">{ylab}</text>')
    for i, c in enumerate(cats):
        x0 = L + i * gw + gw * 0.11
        for j, (nm, vals, col) in enumerate(series):
            val = vals[i]; bh = val / ymax * ph
            o.append(f'<rect x="{x0 + j*bw:.1f}" y="{T+ph-bh:.1f}" width="{bw-1:.1f}" height="{bh:.1f}" fill="{col}"><title>{nm} — {c}: {val:,}</title></rect>')
        o.append(f'<text x="{L + i*gw + gw/2:.1f}" y="{T+ph+15}" text-anchor="middle" fill="#1d2733">{c}</text>')
    if vline is not None:
        x = L + vline * gw
        o.append(f'<line x1="{x:.1f}" y1="{T}" x2="{x:.1f}" y2="{T+ph}" stroke="#c62828" stroke-dasharray="4 3" stroke-width="1.5"/>')
        o.append(f'<text x="{x+4:.1f}" y="{T+10}" fill="#c62828">{note}</text>')
    lx = L
    for nm, _, col in series:
        o.append(f'<rect x="{lx}" y="{h-16}" width="11" height="11" fill="{col}"/><text x="{lx+15}" y="{h-7}" fill="#1d2733">{nm}</text>')
        lx += 22 + len(nm) * 6.3
    o.append(f'<line x1="{L}" y1="{T+ph}" x2="{w-R}" y2="{T+ph}" stroke="#5b6876"/></svg>')
    return "".join(o)

TBS = []

# ---------------- T1: Revenue cutoff ADA ----------------
YE = date(2025, 12, 31)
inv = [  # no, customer, inv date, GL period, terms, ship, delivery, amount
 ("INV-5480","Arcadia Manufacturing",date(2025,12,26),"20X5","FOB shipping point",date(2025,12,26),date(2025,12,29),18400),
 ("INV-5486","Brightline Controls",date(2025,12,29),"20X5","FOB destination",date(2025,12,29),date(2026,1,3),42750),
 ("INV-5489","Coastal Electric",date(2025,12,30),"20X5","FOB shipping point",date(2026,1,2),date(2026,1,5),27300),
 ("INV-5491","Delmar Fabrication",date(2025,12,30),"20X5","FOB shipping point",date(2025,12,30),date(2026,1,4),35900),
 ("INV-5493","Kessler Foods",date(2025,12,31),"20X5","Bill-and-hold",None,None,64000),
 ("INV-5495","Fenwick Tool & Die",date(2025,12,31),"20X5","FOB destination",date(2025,12,28),date(2025,12,31),12600),
 ("INV-5498","Granger Hydraulics",date(2025,12,31),"20X5","FOB destination",date(2025,12,31),date(2026,1,6),51200),
 ("INV-5502","Harlow Systems",date(2026,1,2),"20X6","FOB shipping point",date(2025,12,31),date(2026,1,3),23800),
 ("INV-5505","Ingram Packaging",date(2026,1,3),"20X6","FOB destination",date(2025,12,30),date(2025,12,31),16450),
 ("INV-5508","Jessup Pumps",date(2026,1,4),"20X6","FOB shipping point",date(2026,1,4),date(2026,1,7),9700),
 ("INV-5511","Linden Robotics",date(2026,1,5),"20X6","FOB destination",date(2025,12,31),date(2026,1,5),30100),
 ("INV-5514","Morrow Plastics",date(2026,1,6),"20X6","FOB shipping point",date(2026,1,6),date(2026,1,9),14250),
 ("INV-5517","Norcross Metals",date(2025,12,27),"20X5","FOB shipping point",date(2025,12,27),date(2025,12,30),8900),
 ("INV-5519","Ostrow Valve",date(2026,1,7),"20X6","FOB shipping point",date(2025,12,29),date(2026,1,2),5600),
]
def ctrl_date(r):
    if r[4] == "FOB shipping point": return r[5]
    if r[4] == "FOB destination": return r[6]
    return YE  # bill-and-hold: criteria met per Exhibit 3, control transfers at Dec 31
def per(d): return "20X5" if d <= YE else "20X6"
over = [r for r in inv if r[3]=="20X5" and per(ctrl_date(r))=="20X6"]
under = [r for r in inv if r[3]=="20X6" and per(ctrl_date(r))=="20X5"]
ov, un = sum(r[7] for r in over), sum(r[7] for r in under)
f = lambda d: "—" if d is None else d.strftime("%m/%d/%y").replace("/25","/X5").replace("/26","/X6")
TBS.append(dict(a=3, title="Audit Data Analytics: Revenue Cutoff",
 instr="<p>You are auditing <b>Halvorsen Industrial Supply</b> for the year ended December 31, 20X5. The engagement team ran an audit data analytic (ADA) over sales invoices around year-end. Using the exhibits, determine the misstatements, evaluate the ADA's design, and select the appropriate responses. Enter whole dollars. Enter counts as whole numbers.</p>",
 exhibits=[
  dict(title="1. ADA Design Memo", html="<p><b>Objective:</b> Identify revenue recorded in the wrong period.</p><p><b>Population:</b> Sales invoices of <b>$5,000 or more</b> with an <b>invoice date</b> from 12/24/X5 through 01/07/X6, extracted from the billing module (14 invoices; extract reconciled to the sales journal for those dates). Smaller invoices are covered by a separate analytic.</p><p><b>Rule:</b> Flag any invoice whose GL period differs from the period in which control transferred. Under Halvorsen's contracts, control transfers on the ship date for FOB shipping point terms and on the delivery date for FOB destination terms.</p><p><b>Thresholds:</b> Performance materiality $60,000. Clearly trivial $3,000. The ERP sets the GL date equal to the invoice date.</p>"),
  dict(title="2. ADA Output (Data Extract)", html=tbl(["Invoice","Customer","Invoice date","GL period","Terms","Ship date","Delivery date","Amount"],[[r[0],r[1],f(r[2]),r[3],r[4],f(r[5]),f(r[6]),money(r[7])] for r in inv],(7,))),
  dict(title="3. Email from Controller", html="<p><b>From:</b> P. Novak, Controller<br><b>To:</b> Audit senior<br><b>Re:</b> Cutoff questions</p><p>1) <b>Kessler Foods (INV-5493):</b> Kessler asked us in writing to hold the order because its new cold-storage facility will not open until February. The goods were finished on December 18, tagged with Kessler's name, and stored separately in Bay 7. We cannot ship them to anyone else under the agreement, and they are ready to ship whenever Kessler calls. Your ADA shows no ship date, so it probably flagged this one.</p><p>2) We had a billing backlog after the holidays. Several shipments made December 29–31 were not invoiced until <b>January 8–12</b>, so they were recorded in January.</p><p>3) All shipping and delivery dates in the extract come from the carrier's tracking data, which your IT team tested last month.</p>"),
  dict(title="4. Bill-and-Hold Criteria (ASC 606)", html="<p>Control transfers in a bill-and-hold arrangement only if <b>all</b> of the following are met:</p><ul><li>The reason for the arrangement is substantive (for example, the customer requested it).</li><li>The product is identified separately as belonging to the customer.</li><li>The product is currently ready for physical transfer to the customer.</li><li>The entity cannot use the product or direct it to another customer.</li></ul>"),
  dict(title="5. Visualization: Shipments vs. Invoices Recorded (all invoices)", html=svg_bars("Daily shipments vs. invoices recorded ($000s), all invoice sizes", ["12/22","12/23","12/26","12/29","12/30","12/31","1/2","1/5","1/6","1/7","1/8","1/9","1/12"], [("Shipments (carrier data)",[210,198,185,240,265,290,150,170,160,165,120,115,130],"#5b8fd6"),("Invoices recorded (GL)",[205,201,190,120,140,310,160,175,150,170,230,220,245],"#e0a24a")], 350, "$000s", 50, vline=6, note="Year-end") + "<p>Source: carrier tracking data and the sales journal, all invoice sizes. Prepared by the audit team.</p>")],
 rows=[
  dict(p="Number of invoices in the extract recorded in 20X5 that belong in 20X6", type="num", a=len(over), tol=0, fmt=str(len(over)), e="INV-5486 and INV-5498 (FOB destination, delivered in January) and INV-5489 (FOB shipping point, shipped January 2). INV-5491 shipped December 30 under FOB shipping point, so it belongs in 20X5. INV-5493 meets all bill-and-hold criteria."),
  dict(p="Total amount of 20X5 revenue overstatement identified in the extract", type="num", a=ov, tol=0, fmt=money(ov), e="42,750 + 27,300 + 51,200 = $" + money(ov) + "."),
  dict(p="Number of invoices in the extract recorded in 20X6 that belong in 20X5", type="num", a=len(under), tol=0, fmt=str(len(under)), e="INV-5502 and INV-5519 (FOB shipping point, shipped in December) and INV-5505 (FOB destination, delivered December 31). INV-5511 shipped December 31 but was delivered January 5 under FOB destination, so it belongs in 20X6."),
  dict(p="Total amount of 20X5 revenue understatement identified in the extract", type="num", a=un, tol=0, fmt=money(un), e="23,800 + 16,450 + 5,600 = $" + money(un) + "."),
  dict(p="Net decrease needed to 20X5 revenue for the misstatements identified in the extract", type="num", a=ov-un, tol=0, fmt=money(ov-un), e=money(ov) + " − " + money(un) + " = $" + money(ov-un) + ". Accumulate both the overstatements and the understatements; also evaluate them gross, because netting can hide a pattern."),
  dict(p="INV-5493 (Kessler Foods bill-and-hold)", o=["Not a cutoff error: all four bill-and-hold criteria are met, so control transferred in 20X5","Cutoff error: revenue cannot be recognized until the goods are physically shipped to Kessler","Cutoff error: revenue should be deferred until Kessler's facility opens in February","Not determinable: the ADA output shows no ship date, so the item must be excluded from testing"], a=0, e="The customer requested the hold for a substantive reason, the goods are tagged and segregated, finished and ready to ship, and cannot be redirected. The ADA flag is a false positive because the rule assumes a ship date; the auditor should corroborate the facts (agreement, inspection of Bay 7)."),
  dict(p="What pattern in the visualization (Exhibit 5) is most relevant to the cutoff assertion?", o=["Invoices exceed shipments on 12/31, which proves the bill-and-hold sale is improper","Shipments exceed invoices on 12/29–12/30, and invoices exceed shipments on 1/8–1/12, suggesting December shipments billed in January","Shipments and invoices track closely in early January, so January revenue is fairly stated","Shipments decline after year-end, which indicates December revenue was overstated by channel stuffing"], a=1, e="The gap closes only when the January 8–12 invoicing catches up, which matches the controller's billing backlog. Those December shipments are 20X5 revenue recorded in 20X6."),
  dict(p="The ADA's design most likely FAILED to capture which misstatements?", o=["Invoices shipped in January but dated in December, because the window began December 24","December shipments invoiced January 8–12, because the population was defined by invoice date","FOB destination sales delivered in December, because delivery dates come from the carrier","Bill-and-hold sales, because the rule requires a ship date for every invoice"], a=1, e="Selecting by invoice date through January 7 omits December shipments billed January 8–12 (Exhibit 3, item 2). Those are unrecorded 20X5 revenue (completeness/cutoff). The population should be defined by shipping data, or the window extended."),
  dict(p="Most appropriate response to the design gap", o=["Rerun the ADA using shipping records from late December, matched to invoices whatever their invoice date","Extend the invoice-date window to January 31 and rerun only the FOB destination test","Obtain management's representation that all December shipments were recorded in December","Rely on the carrier tracking data, which IT tested, without changing the population"], a=0, e="Starting from shipping records (the source of the transaction) and matching to invoices regardless of invoice date captures shipments billed late. A representation is not sufficient evidence."),
  dict(p="Assertion primarily affected by the misstatements in this simulation", o=["Occurrence","Accuracy","Cutoff","Classification"], a=2, e="Revenue recorded in the wrong period is a cutoff misstatement. Occurrence is about whether the transaction happened at all."),
  dict(p="Evaluation of the identified misstatements", o=["Clearly trivial in aggregate, so no further consideration is needed","Accumulate them, ask management to correct them, and consider whether the pattern indicates a broader cutoff problem","Treat them as anomalies, because each was explained by shipping terms","Propose only the overstatements, because understatements are conservative"], a=1, e="AU-C 450 requires accumulating misstatements above the clearly trivial threshold and requesting correction. A net $" + money(ov-un) + " exceeds performance materiality, and the population gap means more misstatement may exist."),
 ], ref="ASC 606; AU-C 450; AICPA Guide to Audit Data Analytics"))

# ---------------- T2: JE population completeness ----------------
months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
gl = [3912400,3655100,4812300,4021750,3998600,4377200,4105900,3876450,4250300,4499800,4310650,6105750]
diff = {2:188400, 11:118500}
ext = [g - diff.get(i,0) for i,g in enumerate(gl)]
gl_cnt, miss_mar, miss_dec = 14226, 27, 9
ext_cnt = gl_cnt - miss_mar - miss_dec
tot_diff = sum(gl) - sum(ext)
TBS.append(dict(a=3, title="Audit Data Analytics: Journal Entry Population Reliability",
 instr="<p>Before running journal entry testing for <b>Ridgeway Logistics</b> (year ended December 31, 20X5), you must determine whether the extracted journal entry population is complete and reliable. Use the exhibits. Enter whole dollars and counts.</p>",
 exhibits=[
  dict(title="1. Extraction Log (IT)", html="<p><b>Run date:</b> January 10, 20X6, 6:00 p.m.<br><b>Source:</b> GL journal line table, periods 1–12 of FY20X5<br><b>Filters applied:</b> (a) Source code &lt;&gt; 'INTF' (exclude interface postings, which are summarized elsewhere); (b) Account number IS NOT NULL<br><b>Records:</b> " + f"{ext_cnt:,}" + " journal entries; total debits $" + money(sum(ext)) + "; total credits $" + money(sum(ext) - 1250) + "</p>"),
  dict(title="2. GL Activity Report (from the GL, tested)", html="<p>Total journal entries posted to FY20X5 periods: <b>" + f"{gl_cnt:,}" + "</b> (report run January 20, 20X6).</p>" + tbl(["Month","GL debits","Extract debits"],[[m,money(g),money(e)] for m,g,e in zip(months,gl,ext)],(1,2))),
  dict(title="4. Visualization: Period-12 Journal Entries by Posting Date", html=svg_bars("Journal entries posted to period 12 (December), by posting date", ["1/2","1/5","1/6","1/7","1/8","1/9","1/12","1/13","1/14","1/15"], [("Entries posted",[14,22,18,11,6,3,4,3,2,0],"#5b8fd6")], 25, "Entries", 5, vline=6, note="Extract run 1/10 6 p.m.") + "<p>Source: GL audit trail (posting timestamps).</p>"),
  dict(title="3. Notes from Inquiry", html="<ul><li>The payroll system posts summarized <b>interface</b> entries (source code INTF) to the GL. In 20X5 this happened only in <b>March</b>, when the new payroll system went live (27 entries); before and after that, payroll was keyed manually.</li><li>The controller posted <b>9 post-closing adjusting entries</b> to period 12 on January 12–14, 20X6.</li><li>One July journal line was saved with a blank account number and a <b>$1,250 credit</b>; the controller says it was a keying error left uncorrected.</li><li>The ADA team plans to test entries posted on weekends, by unusual users, and post-closing entries.</li></ul>")],
 rows=[
  dict(p="Total difference between GL debits and extract debits for the year", type="num", a=tot_diff, tol=0, fmt=money(tot_diff), e="March $188,400 + December $118,500 = $" + money(tot_diff) + "."),
  dict(p="Number of journal entries missing from the extract", type="num", a=gl_cnt-ext_cnt, tol=0, fmt=str(gl_cnt-ext_cnt), e=f"{gl_cnt:,} − {ext_cnt:,} = {gl_cnt-ext_cnt}: 27 March interface entries plus 9 post-closing entries."),
  dict(p="Cause of the March difference", o=["Filter (a) excluded the payroll interface entries posted when the new system went live","The extract was run before the March period was closed","Filter (b) excluded lines with blank account numbers","Debits and credits were transposed for the March payroll entries"], a=0, e="Interface (INTF) postings occurred only in March, and filter (a) excludes them."),
  dict(p="Cause of the December difference", o=["Filter (a) excluded December interface entries for year-end payroll","The 9 post-closing entries were posted January 12–14, after the January 10 extract","Filter (b) excluded December lines with blank account numbers","The GL report double-counted December reversing entries"], a=1, e="Entries posted to period 12 after the extract ran cannot be in it. These are the highest-risk entries for management override."),
  dict(p="Why extract debits exceed extract credits by $1,250", o=["Filter (b) dropped the July credit line with the blank account number, leaving that entry one-sided","The interface entries excluded in March included $1,250 of credits","Rounding differences arise when debits and credits are totaled separately","The post-closing entries contained a $1,250 unbalanced debit"], a=0, e="Filter (b) excluded only the credit line, so the extract is out of balance by that line. The blank-account line itself is a notable item (an unposted or misposted amount)."),
  dict(p="Conclusion on the extracted population", o=["Suitable, because the differences are below performance materiality","Not suitable yet: it omits the post-closing entries and interface entries, which are within the scope of journal entry testing","Suitable for weekend and user tests, because only the post-closing test is affected","Not suitable, because the IT team, not the auditor, ran the extraction"], a=1, e="The population must be complete for the relevant data. It omits the very entries (post-closing, system-generated) that fraud-focused JE testing targets, so materiality comparisons are not the point."),
  dict(p="Most appropriate next step", o=["Proceed with the extract and test the 36 missing entries manually at the end of the audit","Have IT re-extract without filters (a) and (b) after period 12 is final, then reconcile again to the GL","Ask the controller to confirm in writing that no other entries were posted after January 10","Reduce the scope of JE testing to the periods that reconcile (all months except March and December)"], a=1, e="Removing the filters and extracting after the period is final, then re-reconciling counts and totals, establishes a complete population. Representations or scope cuts do not."),
  dict(p="The reconciliation of extract counts and totals to the GL primarily provides evidence about", o=["The occurrence of the journal entries in the population","The completeness and accuracy of information produced by the entity","The authorization of the journal entries posted","The classification of entries among GL accounts"], a=1, e="AU-C 500 requires the auditor to evaluate whether information produced by the entity is sufficiently complete and accurate for the auditor's purpose."),
  dict(p="Which planned test is MOST compromised by the current extract?", o=["Entries posted on weekends","Entries posted by unusual users","Post-closing adjusting entries","Entries with round-dollar amounts"], a=2, e="None of the 9 post-closing entries are in the extract, so that test would return nothing. The other tests lose only the March interface entries."),
 ], ref="AU-C 240 (journal entries); AU-C 500; AICPA Guide to Audit Data Analytics"))

# ---------------- T3: Assertions ----------------
A_LIST = ["Occurrence","Completeness","Accuracy","Cutoff","Classification","Existence","Rights and obligations","Valuation and allocation","Presentation"]
assert_rows = [
 ("Select receiving reports dated in the last five days of 20X5 and the first five days of 20X6, and determine whether each purchase was recorded in the proper period.",3,"Testing both sides of year-end for the period recorded tests cutoff."),
 ("Vouch a sample of entries in the sales journal to customer orders and bills of lading.",0,"Vouching from the records to supporting documents tests whether recorded sales occurred."),
 ("Examine January cash disbursements for goods received in December, and trace them to the year-end accounts payable listing.",1,"This is the search for unrecorded liabilities: it tests whether all December liabilities were recorded."),
 ("Recompute the allowance for doubtful accounts using the aging and historical loss rates by aging category.",7,"Recomputing the allowance tests the net realizable value of receivables."),
 ("Inspect vehicle titles and property tax bills for recorded vehicles and buildings.",6,"Titles and tax bills show legal ownership."),
 ("Review the account coding on capital expenditure invoices to determine whether equipment purchases were charged to equipment rather than supplies expense.",4,"Whether transactions were recorded in the proper accounts is classification."),
 ("Recompute extensions (quantity × price) and footings on a sample of recorded sales invoices.",2,"Recomputing amounts tests the accuracy of recorded transactions."),
 ("Physically examine a sample of equipment items selected from the fixed asset register.",5,"Selecting from the register and inspecting the asset tests existence."),
 ("Trace a sample of count tags from the warehouse floor to the final inventory listing.",1,"Tracing from the floor to the listing tests whether all goods on hand are recorded."),
 ("Compare inventory unit costs with recent vendor invoices, and compare carrying amounts with selling prices after year-end less costs to sell.",7,"Cost testing and the lower of cost and net realizable value test valuation."),
 ("Read the debt footnote and agree the maturities, interest rates, and covenant terms described to the loan agreements.",8,"Whether disclosures are appropriately described and understandable is presentation."),
 ("Obtain a confirmation from the custodian that the investment securities recorded at year-end are held in safekeeping.",5,"A custodian confirmation of recorded securities primarily tests existence."),
]
TBS.append(dict(a=3, title="Audit Assertions: Matching Procedures to Assertions",
 instr="<p>For each audit procedure performed in the audit of <b>Bramwell Equipment Co.</b>, select the assertion that the procedure <b>primarily</b> addresses. An assertion may be used once, more than once, or not at all. Watch the <b>direction</b> of each test (from records to documents, or from documents to records).</p>",
 exhibits=[dict(title="Assertion Definitions (AU-C 315)", html="<p><b>Classes of transactions:</b> occurrence, completeness, accuracy, cutoff, classification, presentation.<br><b>Account balances:</b> existence, rights and obligations, completeness, accuracy valuation and allocation, classification, presentation.</p><p><b>Direction of testing:</b> vouching (records → source documents) tests occurrence/existence; tracing (source documents → records) tests completeness.</p>")],
 lists={"A":A_LIST},
 rows=[dict(p=p, list="A", a=a, e=e) for p,a,e in assert_rows], ref="AU-C 315; AU-C 330"))

# ---------------- T4: Risks to procedures ----------------
PROC = [
 "Examine shipping documents for sales recorded in the last week of the year and the first week of the next year",
 "Send positive confirmations to customers, with alternative procedures (subsequent receipts, shipping documents) for nonresponses",
 "Send negative confirmations to customers with small balances",
 "Review cash disbursements and unpaid vendor invoices after year-end for liabilities that belong in the current year",
 "Confirm accounts payable only with vendors that have large recorded balances",
 "Review inventory turnover reports, observe slow-moving items at the count, and compare cost with net realizable value",
 "Inspect consignment agreements and receiving records, and confirm goods held for others",
 "Prepare a schedule of interbank transfers around year-end and compare book and bank dates",
 "Obtain a cutoff bank statement and trace outstanding checks to it",
 "Compare payroll records with HR files and observe a surprise distribution of paychecks",
 "Recompute gross pay and withholdings for a sample of employees",
 "Read loan agreements, recompute covenant ratios, and evaluate the debt disclosures",
 "Compare remittance advices and deposit slips with the postings to individual customer accounts",
 "Send a letter of inquiry to outside legal counsel and review legal expense invoices",
 "Vouch PP&E additions to invoices, inspect the assets, and evaluate whether costs meet capitalization criteria",
 "Review repairs and maintenance expense for amounts that should have been capitalized",
]
risk_rows = [
 ("Sales staff are paid quarterly commissions on shipments, and in prior years sales were recorded when orders were invoiced, before goods left the dock.",0,"The risk is December sales recorded before shipment (cutoff). Examining shipping documents for sales recorded around year-end addresses it."),
 ("A new sales manager added six large distributor accounts in the fourth quarter. Their balances make up 30% of receivables, and two have no payment history.",1,"Existence of large, risky balances calls for positive confirmations with alternative procedures. Negative confirmations are appropriate only for small, low-risk balances."),
 ("Ridgeway's cash position was tight at year-end, and the CFO asked AP to \"hold invoices until January.\"",3,"Unrecorded liabilities (completeness) are found by searching subsequent disbursements and unpaid invoices. Confirming large recorded balances will not find unrecorded ones."),
 ("Demand for the company's older product line fell sharply after a competitor's launch, but standard costs were not updated.",5,"The risk is inventory carried above net realizable value (valuation)."),
 ("The company stores goods for a supplier in its warehouse under a consignment arrangement, and count teams were not told which bins hold them.",6,"Including consigned goods owned by others is a rights and obligations (and existence) risk."),
 ("The treasurer controls three bank accounts and could move money between them at year-end to conceal a shortage.",7,"Concealing a shortage through transfers is kiting. A bank transfer schedule compares book and bank dates for transfers around year-end."),
 ("The payroll supervisor can add employees to the master file and also distributes paychecks to supervisors for their crews.",9,"The risk is fictitious employees (occurrence). Matching to HR files and a surprise distribution address it. Recomputing pay tests accuracy only."),
 ("The company's term loan requires a minimum current ratio of 1.5; the unaudited ratio is 1.52.",11,"The risk is an undisclosed covenant violation and misclassified debt (presentation/classification)."),
 ("Management capitalized a large \"maintenance program\" during the year, which increased reported EBITDA used in bonus calculations.",14,"The risk is overstated PP&E (expenses capitalized). Vouching additions and evaluating capitalization criteria addresses it. Reviewing repairs expense addresses the opposite risk (understatement)."),
 ("A cashier who opens the mail also posts receipts to the customer ledger, and customers have complained about payments not being credited.",12,"Complaints about missing credits suggest lapping. Comparing remittance details and deposits with customer postings detects it."),
 ("The company received a demand letter from a former distributor alleging breach of contract; management says it has no merit.",13,"Litigation (completeness of contingencies and disclosure) is addressed by a letter to legal counsel and review of legal expenses."),
]
risk_extra = [
 dict(p="The commission-driven cutoff risk (first risk above) is a fraud risk and therefore a significant risk. Controls will not be tested. The substantive response must:", o=["Include tests of details, performed at or near year-end","Consist of substantive analytical procedures at an interim date","Include tests of controls over shipping, because the risk is significant","Be limited to inquiry of sales staff, corroborated by the commission plan"], a=0, e="AU-C 330: a significant risk addressed only substantively requires tests of details. A fraud risk with no reliance on controls points to procedures at or near year-end."),
 dict(p="The team wants to send the distributor confirmations (second risk above) as of October 31. This is acceptable only if:", o=["The confirmations are positive and all of them are returned","Substantive procedures (with tests of controls if relying on them) cover the period from October 31 to year-end","Management represents that no unusual transactions occurred after October 31","The balances at October 31 are larger than those at year-end"], a=1, e="AU-C 330 permits interim procedures if the auditor performs further procedures covering the remaining period that provide a reasonable basis for extending the conclusions to year-end."),
]
TBS.append(dict(a=2, title="Further Audit Procedures: Responding to Identified Risks",
 instr="<p>The engagement team for <b>Ridgeway Logistics</b> documented the risks below. For each risk, select the further audit procedure that <b>most directly</b> responds to it. A procedure may be used once, more than once, or not at all. Several procedures are plausible but address a different assertion or the opposite direction of misstatement.</p>",
 exhibits=[dict(title="Planning Note", html="<p>Overall materiality $450,000. All risks below were assessed as risks of material misstatement at the assertion level. Controls will not be relied on for any of these risks, so the response is substantive.</p>")],
 lists={"P":PROC},
 rows=[dict(p=p, list="P", a=a, e=e) for p,a,e in risk_rows] + risk_extra, ref="AU-C 330; AU-C 501; AU-C 505"))

# ---------------- T5: Nature, timing, extent ----------------
DR = ["Low","Moderate","High"]
APP = ["Substantive procedures only; must include tests of details","Substantive procedures only; analytical procedures or tests of details","Combined approach: rely on tested controls with reduced substantive procedures","Tests of controls only; no substantive procedures needed"]
TIM = ["At or near year-end","At an interim date, with no procedures for the remaining period","At an interim date, with substantive procedures covering the remaining period","Timing does not affect the evidence for this assertion"]
TBS.append(dict(a=2, title="Further Audit Procedures: Nature, Timing, and Extent",
 instr="<p>Using the risk assessment summary for <b>Calloway Medical Supply</b>, determine the acceptable level of detection risk and the planned nature and timing of further audit procedures. Use the detection risk matrix in Exhibit 2.</p>",
 exhibits=[
  dict(title="1. Risk Assessment Summary", html=tbl(["Ref","Account — assertion","Inherent risk","Control risk","Other information"],[
   ["A","Revenue — occurrence","High","Maximum (controls not tested)","Fraud risk identified: management bonus tied to revenue growth. Treated as a significant risk."],
   ["B","Payroll expense — occurrence","Low","Low (controls tested; effective)","Stable workforce; payroll is predictable from headcount and rates."],
   ["C","Inventory — valuation","High","Low (controls tested; effective)","Rapid product obsolescence in the industry; not a significant risk."],
   ["D","Prepaid insurance — existence","Low","Maximum (controls not tested)","Material but routine; not a significant risk."],
   ["E","Accounts receivable — existence","High","Low (controls tested at 9/30; effective)","Team proposes confirming balances as of 10/31."]])),
  dict(title="2. Detection Risk Matrix", html=tbl(["","Control risk: Low","Control risk: Maximum"],[["Inherent risk: High","Moderate","Low"],["Inherent risk: Low","High","Moderate"]]) + "<p>Acceptable detection risk is inversely related to the assessed risk of material misstatement.</p>")],
 lists={"DR":DR,"APP":APP,"TIM":TIM},
 rows=[
  dict(p="A — acceptable detection risk", list="DR", a=0, e="High inherent risk and maximum control risk → low acceptable detection risk."),
  dict(p="A — nature of further procedures", list="APP", a=0, e="A significant risk addressed only substantively requires tests of details (AU-C 330)."),
  dict(p="A — timing", list="TIM", a=0, e="With low acceptable detection risk and a fraud risk, substantive procedures are performed at or near year-end."),
  dict(p="B — acceptable detection risk", list="DR", a=2, e="Low inherent risk and low control risk → high acceptable detection risk."),
  dict(p="B — nature of further procedures", list="APP", a=2, e="Controls were tested and effective, and payroll is predictable, so a combined approach with reduced substantive work (such as substantive analytics) is appropriate."),
  dict(p="C — acceptable detection risk", list="DR", a=1, e="High inherent risk and low control risk → moderate acceptable detection risk."),
  dict(p="D — acceptable detection risk", list="DR", a=1, e="Low inherent risk and maximum control risk → moderate acceptable detection risk."),
  dict(p="D — nature of further procedures", list="APP", a=1, e="Controls are not relied on, so the approach is substantive only. It is not a significant risk, so analytics or tests of details may be used."),
  dict(p="E — timing of the confirmations", list="TIM", a=2, e="Confirming at an interim date is acceptable when controls are effective, provided substantive procedures (with any needed tests of controls) cover the period from 10/31 to year-end (AU-C 330)."),
  dict(p="B — if a later test of payroll controls finds deviations above the tolerable rate, acceptable detection risk becomes", list="DR", a=1, e="Control risk is then assessed at maximum. Low inherent risk with maximum control risk → moderate detection risk, so more substantive work is needed."),
  dict(p="Which statement applies regardless of the assessed risks?", o=["Substantive procedures are required for each material class of transactions, account balance, and disclosure","Tests of controls are required for every relevant assertion","Tests of details are required for every material account balance","Substantive analytics are prohibited when control risk is at maximum"], a=0, e="AU-C 330 requires substantive procedures for each material class, balance, and disclosure because the risk assessment is judgmental and controls have inherent limitations."),
 ], ref="AU-C 330; AU-C 315 (SAS 145)"))

# ---------------- T6: Payroll ADA ----------------
hr = {"E101":("Abbott","Active",None,"4411"),"E102":("Baines","Active",None,"7720"),"E103":("Cortez","Terminated",date(2025,11,15),"3381"),
      "E104":("Dutta","Active",None,"5502"),"E105":("Ellis","Active",None,"7720"),"E106":("Faber","Terminated",date(2025,12,20),"9014"),
      "E107":("Grant","Active",None,"6650"),"E108":("Hale","Unpaid leave",None,"1209"),"E109":("Ivers","Active",None,"4411"),"E110":("Jonas","Terminated",date(2025,10,31),"8830")}
addr = {"E101":"12 Elm St","E102":"9 Oak Ave","E103":"44 Pine Rd","E104":"7 Birch Ln","E105":"9 Oak Ave","E106":"3 Cedar Ct","E107":"21 Maple Dr","E108":"5 Ash Way","E109":"60 Spruce St","E110":"18 Willow Ln"}
pay = [("E101","Abbott",3200,"4411"),("E102","Baines",2850,"7720"),("E103","Cortez",2400,"3381"),("E104","Dutta",3600,"5502"),("E105","Ellis",2950,"7720"),
       ("E106","Faber",1150,"9014"),("E107","Grant",3050,"6650"),("E108","Hale",2700,"1209"),("E109","Ivers",2500,"4411"),("E110","Jonas",2600,"8830"),("E111","Kerr",2750,"4411")]
pstart = date(2025,12,16)
r1 = [p for p in pay if p[0] not in hr]
r2 = [p for p in pay if p[0] in hr and hr[p[0]][2] and pstart > hr[p[0]][2]]
r3 = [p for p in pay if p[0] in hr and hr[p[0]][1]=="Unpaid leave"]
from collections import Counter
cnt = Counter(p[3] for p in pay)
r4 = [p for p in pay if cnt[p[3]] >= 2]
flag = {p[0]:p for p in r1+r2+r3+r4}
tot_flag = sum(p[2] for p in flag.values())
TBS.append(dict(a=3, title="Audit Data Analytics: Payroll Exceptions",
 instr="<p>As part of responding to a fraud risk in payroll at <b>Tamsin Health Clinics</b>, the team ran an ADA comparing the December 31, 20X5 payroll (pay period December 16–31) with the HR master file. Evaluate the results using the exhibits. Enter whole dollars and counts.</p>",
 exhibits=[
  dict(title="1. ADA Rules", html="<ol><li><b>R1:</b> Payee not in the HR master file.</li><li><b>R2:</b> Payee paid for a pay period that <b>began after</b> the employee's termination date.</li><li><b>R3:</b> Payee paid while HR status is \"Unpaid leave.\"</li><li><b>R4:</b> Bank account shared by two or more payees.</li></ol><p>A payment can meet more than one rule.</p>"),
  dict(title="2. HR Master File (extract tested for completeness and accuracy)", html=tbl(["Emp ID","Name","Status","Termination date","Bank acct (last 4)","Home address"],[[k,v[0],v[1],v[2].strftime('%m/%d/%y').replace('/25','/X5') if v[2] else "—",v[3],addr[k]] for k,v in hr.items()])),
  dict(title="3. Payroll Register — Paid 12/31/X5 (period 12/16–12/31)", html=tbl(["Emp ID","Name","Net pay","Deposited to acct (last 4)"],[[p[0],p[1],money(p[2]),p[3]] for p in pay],(2,))),
  dict(title="5. Visualization: Payees per Bank Account (12/31 payroll)", html=svg_bars("Number of payees depositing to each bank account", ["4411","7720","3381","5502","9014","6650","1209","8830"], [("Payees",[3,2,1,1,1,1,1,1],"#5b8fd6")], 4, "Payees", 1) + "<p>Source: ADA output (R4 analysis).</p>"),
  dict(title="4. Payroll Supervisor Comment", html="<p>\"Faber's last day was December 20; the 12/31 check is his prorated final pay. Baines and Ellis are married. Kerr is a new hire from December; HR is behind on paperwork. I can add employees in the system myself when HR is slow.\"</p>")],
 rows=[
  dict(p="Number of payments meeting R2", type="num", a=len(r2), tol=0, fmt=str(len(r2)), e="Cortez (terminated 11/15) and Jonas (terminated 10/31). Faber's period began 12/16, before his 12/20 termination, so R2 is not met."),
  dict(p="Total amount of payments meeting R2", type="num", a=sum(p[2] for p in r2), tol=0, fmt=money(sum(p[2] for p in r2)), e="2,400 + 2,600 = $" + money(sum(p[2] for p in r2)) + "."),
  dict(p="Number of payees meeting R4", type="num", a=len(r4), tol=0, fmt=str(len(r4)), e="Account 4411: Abbott, Ivers, Kerr. Account 7720: Baines, Ellis. Total " + str(len(r4)) + "."),
  dict(p="Total amount of payments meeting at least one rule (count each payment once)", type="num", a=tot_flag, tol=0, fmt=money(tot_flag), e="Kerr 2,750 + Cortez 2,400 + Jonas 2,600 + Hale 2,700 + Abbott 3,200 + Ivers 2,500 + Baines 2,850 + Ellis 2,950 = $" + money(tot_flag) + ". Faber, Dutta, and Grant meet no rule."),
  dict(p="Faber's 12/31 payment", o=["Not an exception under the rules; verify that the amount is a proper proration for December 16–20","An R2 exception, because Faber was paid after his termination date","An R1 exception, because terminated employees are removed from the HR master file","An exception only if the payment exceeds his normal semi-monthly pay"], a=0, e="R2 applies only when the pay period began after termination. The auditor still checks that $1,150 is reasonable for five working days."),
  dict(p="Highest-risk item for follow-up", o=["Account 7720, because two employees at the same address share it","Account 4411, because it receives pay for three payees, including one not in the HR file","Hale, because paying an employee on unpaid leave is the largest single exception","Cortez and Jonas, because terminated employees are the most common payroll fraud"], a=1, e="One account collecting pay for three people, one of whom (Kerr) has no HR record, combined with a supervisor who can add employees, indicates a possible fictitious employee scheme."),
  dict(p="Most appropriate procedure for Kerr", o=["Accept the supervisor's explanation and confirm with HR that Kerr's paperwork is pending","Obtain HR hiring documents and I-9/tax forms, verify identity and work performed, and identify the 4411 account holder","Recompute Kerr's net pay from the approved pay rate and hours","Send Kerr a confirmation of December earnings at the address on file"], a=1, e="The auditor needs evidence that Kerr exists and worked, and who owns the shared account. Recomputation tests accuracy, and a confirmation could go to the perpetrator."),
  dict(p="Assertion primarily at risk from the R1, R2, and R4 exceptions", o=["Occurrence of payroll expense","Accuracy of payroll expense","Completeness of accrued payroll","Classification of payroll expense"], a=0, e="Payments to nonexistent or departed employees are payroll expense that did not occur for the entity's benefit."),
  dict(p="Baines and Ellis (shared account and address)", o=["Conclude they are fictitious, because shared accounts always indicate fraud","Corroborate the explanation (HR records, both employees' existence and work) before clearing the exception","Exclude them from the evaluation, because the supervisor explained the relationship","Report them to those charged with governance as a fraud"], a=1, e="A married couple sharing an account is plausible, but the explanation came from the person who controls the master file, so it must be corroborated."),
  dict(p="The supervisor's ability to add employees combined with these results is best described as", o=["A risk factor indicating opportunity, plus possible fraud requiring communication to an appropriate level of management","An inherent limitation of internal control that needs no further action","A deficiency that matters only if the total exceeds performance materiality","An incentive or pressure fraud risk factor"], a=0, e="Incompatible duties create opportunity. Indications of fraud must be communicated to an appropriate level of management, and to TCWG if management is involved or the effect is material (AU-C 240)."),
 ], ref="AU-C 240; AU-C 500; AICPA Guide to Audit Data Analytics"))

# ---------------- T7: Substantive analytical procedure ----------------
props = [("Oakview",120,0.95,1450,1991200),("Riverbend",80,0.90,1800,1612500),("Summit",60,0.98,2100,1470900),("Laurel",40,0.85,1200,506300)]
calc = []
for n,u,o,r,rec in props:
    exp = round(u*o*r*12)
    thr = min(25000, round(rec*0.03))
    calc.append((n,exp,rec,rec-exp,thr,abs(rec-exp)>thr))
rb = calc[1]; la = calc[3]
n_inv = sum(1 for c in calc if c[5]); tot_exp = sum(c[1] for c in calc)
TBS.append(dict(a=3, title="Substantive Analytical Procedure: Rental Revenue",
 instr="<p>You are performing a substantive analytical procedure on rental revenue for <b>Westgate Residential REIT</b> for 20X5. Use the exhibits to develop expectations, compare them with recorded amounts, and evaluate the results. Enter whole dollars and counts.</p>",
 exhibits=[
  dict(title="1. Property Data", html=tbl(["Property","Units","Average occupancy","Average monthly rent per occupied unit","Recorded 20X5 rental revenue"],[[n,u,f"{o:.0%}",money(r),money(rec)] for n,u,o,r,rec in props],(1,2,3,4)) + "<p>Occupancy comes from the property management system's monthly occupancy reports; rents come from the rent roll. The team tested controls over the rent roll; occupancy reports have not yet been tested.</p>"),
  dict(title="2. Procedure Design", html="<p><b>Expectation</b> per property = Units × Average occupancy × Average monthly rent × 12.</p><p><b>Threshold for investigation</b> per property = the <b>lesser</b> of $25,000 or 3% of recorded rental revenue for that property. Investigate any difference (in either direction) greater than the threshold.</p>"),
  dict(title="4. Visualization: Recorded vs. Expected Revenue", html=svg_bars("Recorded vs. expected 20X5 rental revenue ($000s)", [c[0] for c in calc], [("Recorded",[round(c[2]/1000) for c in calc],"#5b8fd6"),("Expected",[round(c[1]/1000) for c in calc],"#e0a24a")], 2500, "$000s", 500) + "<p>Expected amounts use the formula in Exhibit 2.</p>"),
  dict(title="3. Management Explanation", html="<p>\"Riverbend's revenue is higher because we started charging $75 per month for covered parking in 20X5, and parking fees are recorded in rental revenue.\"</p>")],
 rows=[
  dict(p="Expected 20X5 rental revenue for Riverbend", type="num", a=rb[1], tol=0, fmt=money(rb[1]), e="80 × 90% × 1,800 × 12 = $" + money(rb[1]) + "."),
  dict(p="Riverbend difference (recorded − expected)", type="num", a=rb[3], tol=0, fmt=money(rb[3]), e="1,612,500 − " + money(rb[1]) + " = $" + money(rb[3]) + "."),
  dict(p="Investigation threshold for Laurel", type="num", a=la[4], tol=1, fmt=money(la[4]), e="Lesser of $25,000 and 3% × 506,300 = $15,189. So $" + money(la[4]) + "."),
  dict(p="Number of properties whose difference exceeds the threshold", type="num", a=n_inv, tol=0, fmt=str(n_inv), e="Riverbend (57,300 > 25,000) and Laurel (16,700 > 15,189). Oakview (7,600) and Summit (−10,860) are within $25,000."),
  dict(p="Total expected rental revenue for all four properties", type="num", a=tot_exp, tol=0, fmt=money(tot_exp), e="1,983,600 + 1,555,200 + 1,481,760 + 489,600 = $" + money(tot_exp) + "."),
  dict(p="Before relying on the expectation, the auditor must", o=["Obtain management's representation that the occupancy reports are accurate","Test the reliability of the occupancy data (controls over it or the data itself)","Compare the occupancy rates with the prior year's rates","Nothing further, because the rent roll controls were tested"], a=1, e="The expectation uses occupancy data that has not been tested. AU-C 520 requires evaluating the reliability of the data used to develop expectations."),
  dict(p="Most appropriate response to management's explanation for Riverbend", o=["Accept it, because parking income is a plausible reason for higher revenue","Corroborate it (parking agreements and fees), quantify its effect, and investigate any unexplained remainder above the threshold","Reject it and propose an adjustment for the full $57,300 difference","Lower the threshold for Riverbend to 1% and repeat the analytic"], a=1, e="Explanations must be corroborated and quantified. For example, if 72 occupied units paid $75 a month, parking would explain about $64,800; the auditor verifies how many units actually pay."),
  dict(p="A recorded amount ABOVE expectation primarily raises concern about", o=["Completeness of rental revenue","Occurrence and accuracy of rental revenue","Rights and obligations relating to the properties","Classification of revenue as operating income"], a=1, e="Revenue higher than expected suggests possible overstatement (occurrence/accuracy). Summit, below expectation but within the threshold, would relate to completeness."),
  dict(p="Which change would most improve the precision of this expectation?", o=["Using annual totals for all properties combined","Developing expectations by property and month using monthly occupancy and rent changes","Raising the threshold to the lesser of $50,000 or 5%","Using the prior year's recorded revenue adjusted for inflation"], a=1, e="Disaggregation (by property and month) improves precision. Combining data or raising the threshold reduces it."),
  dict(p="If revenue occurrence had been assessed as a significant risk and the response were substantive only, this analytic alone would be", o=["Sufficient, because the expectation is developed from independent data","Not sufficient; tests of details would also be required","Sufficient, if the threshold were reduced to the clearly trivial amount","Not permitted, because analytics may not be used for significant risks"], a=1, e="AU-C 330: when the approach to a significant risk is substantive only, it must include tests of details. Analytics may still be performed, just not alone."),
 ], ref="AU-C 520; AU-C 330"))


# ---------------- T8: Benford's Law ----------------
import math
digits = list(range(1,10))
exp_pct = [round(math.log10(1+1/d)*100,1) for d in digits]
act_cnt = [706,410,288,341,144,154,132,118,107]
N = sum(act_cnt); assert N == 2400
act_pct = [round(c/N*100,1) for c in act_cnt]
exp_cnt = [round(N*math.log10(1+1/d)) for d in digits]
excess = [a-e for a,e in zip(act_cnt,exp_cnt)]
big = max(range(9), key=lambda i: excess[i])
drill = [("Vendor A — Prentiss Supply",61,298700,"Multiple invoices dated the same day for 22 dates"),("Vendor B — Kalmar Services",58,285300,"Invoice numbers sequential across \"different\" orders"),("Vendor C — Northgate Repair",45,220900,"Added to vendor master in March by the AP supervisor"),("All other vendors (41)",55,224600,"No unusual pattern noted")]
conc = sum(d[2] for d in drill[:3])
TBS.append(dict(a=3, title="Audit Data Analytics: Benford's Law (First-Digit Test)",
 instr="<p>As a fraud-focused risk assessment ADA for <b>Pellston Manufacturing</b>, the team applied a Benford's Law first-digit test to all 20X5 vendor payments. Interpret the chart and drill-down, and select responses. Enter whole numbers.</p>",
 exhibits=[
  dict(title="1. ADA Design", html="<p><b>Population:</b> all " + f"{N:,}" + " vendor payments in 20X5 (after excluding payments under $10). <b>Policy:</b> payments of <b>$5,000 or more</b> require the controller's approval; payments under $5,000 need only the AP supervisor's approval. Overall materiality $500,000.</p>"),
  dict(title="2. Chart: First-Digit Distribution", html=svg_bars("First digit of vendor payment amounts: actual vs. Benford expected (%)", [str(d) for d in digits], [("Actual %",act_pct,"#5b8fd6"),("Benford expected %",exp_pct,"#e0a24a")], 35, "% of payments", 5, pct=True) + tbl(["First digit"]+[str(d) for d in digits],[["Actual count"]+[str(c) for c in act_cnt],["Actual %"]+[f"{p}%" for p in act_pct],["Expected %"]+[f"{p}%" for p in exp_pct]])),
  dict(title="3. Drill-Down: Payments $4,800–$4,999", html=tbl(["Vendor","Payments","Total paid","Observation"],[[d[0],d[1],money(d[2]),d[3]] for d in drill],(1,2)))],
 rows=[
  dict(p="First digit with the largest excess of actual over expected payments", o=["1","2","4","5","9"], a=2, keepOrder=True, e="Digit 4 is 14.2% actual versus 9.7% expected, far above every other digit."),
  dict(p="Approximate number of payments beginning with the digit 4 in excess of the Benford expectation (actual − expected count)", type="num", a=excess[big], tol=1, fmt=str(excess[big]), e="Expected = 2,400 × log10(1 + 1/4) = 2,400 × 9.69% ≈ " + str(exp_cnt[big]) + ". Excess = " + str(act_cnt[big]) + " − " + str(exp_cnt[big]) + " = " + str(excess[big]) + "."),
  dict(p="Most likely explanation of the spike, given the approval policy", o=["Payments split to stay just below the $5,000 controller-approval threshold","Normal clustering, because vendor prices commonly start with the digit 4","A data extraction error that dropped payments beginning with 5","Recurring rent payments of $4,250 per month"], a=0, e="An excess just below an approval limit, with too few 5s, is the classic sign of splitting purchases to avoid a control (or fictitious invoices kept under the limit)."),
  dict(p="Total paid to Vendors A, B, and C in the $4,800–$4,999 range", type="num", a=conc, tol=0, fmt=money(conc), e="298,700 + 285,300 + 220,900 = $" + money(conc) + ", more than overall materiality of $500,000."),
  dict(p="Which vendor's observation most strongly suggests a fictitious vendor rather than split purchases?", o=["Vendor A — same-day multiple invoices","Vendor B — sequential invoice numbers","Vendor C — added by the AP supervisor, who also approves sub-$5,000 payments","All other vendors — no unusual pattern"], a=2, e="A vendor set up by the person who also approves payments below the threshold combines opportunity with concealment, a fictitious-vendor red flag. A and B look more like splitting by legitimate vendors."),
  dict(p="Most appropriate next procedure", o=["Propose an adjustment for the excess payments beginning with 4","Examine invoices, receiving evidence, and approvals for the drill-down payments, and verify Vendor C's existence and ownership","Rerun the Benford test with a larger population including 20X4","Conclude no misstatement, because each payment is below the approval threshold"], a=1, e="Benford output shows where to look. Further procedures must determine whether the payments are for real goods or services and were properly authorized."),
  dict(p="Which payments should be excluded before applying a first-digit test?", o=["Payments to new vendors added during the year","Recurring fixed-amount payments, such as rent and loan installments","Payments approved by the controller","Payments made by electronic funds transfer"], a=1, e="Fixed, assigned, or repeated amounts are not naturally occurring numbers and distort the distribution."),
  dict(p="The Benford result, by itself, is best described as", o=["Sufficient appropriate evidence that payments are misstated","A risk assessment result indicating where further procedures are needed","Evidence that the approval control operated effectively","A substantive analytical procedure that reduces tests of details"], a=1, e="Here the ADA is used for risk assessment. It identifies anomalies but does not by itself establish misstatement."),
  dict(p="Assertion most at risk for the drill-down payments", o=["Occurrence of purchases and expenses","Completeness of accounts payable","Classification of expenses","Cutoff of purchases"], a=0, e="Split or fictitious invoices raise the risk that recorded purchases did not occur or were not authorized."),
 ], ref="AICPA Guide to Audit Data Analytics; AU-C 240"))

order = [0,2, 3,5,7, 1,6]  # T5 (nature/timing) folded into T4; Benford added  # testlets of 2 / 3 / 2
chunk = {"exam": 8, "title": "TBS Drill: Data Analytics, Assertions & Further Procedures", "tag": "TBS · HARD", "mcq": [], "tbs": [TBS[i] for i in order]}

# Balanced dropdown wording (keeps the correct answer from being the longest choice). Keys: (display TBS #, row #).
OVR = {
 (1,7): ["Invoices exceed shipments on 12/31, which shows the Kessler bill-and-hold sale must be reversed","Shipments exceed invoices on 12/29–30, and invoices exceed shipments on 1/8–1/12","Shipments and invoices track closely in early January, so the January cutoff is fairly stated","Shipments fall after year-end, which indicates December revenue was inflated by channel stuffing"],
 (1,8): ["Invoices shipped in January but dated in December, because the window began on December 24","December shipments invoiced January 8–12, because the population was defined by invoice date","FOB destination sales delivered in December, because the delivery dates come from carrier records","Bill-and-hold sales, because the ADA rule requires a ship date for every invoice that it tests"],
 (1,9): ["Rerun the ADA starting from late-December shipping records, matched to invoices of any date","Extend the invoice-date window to January 31 and rerun only the FOB destination test","Obtain management's written representation that all December shipments were recorded in December","Rely on the carrier tracking data, which IT tested, without changing the population"],
 (1,11): ["Clearly trivial once overstatements and understatements are netted, so no further work is needed","Accumulate them, request correction, and consider whether they indicate a wider cutoff problem","Treat them as anomalies, because each was explained by shipping terms","Propose only the overstatements, because revenue understatements are conservative and can be ignored"],
 (3,13): ["The confirmations are positive, and every customer returns a signed confirmation by year-end","Procedures covering October 31 to year-end support extending the interim conclusions","Management represents in writing that no unusual transactions occurred after October 31","The balances at October 31 are larger than those at year-end"],
 (4,5): ["Not an exception under the rules; verify the amount is a proper proration for 12/16–12/20","An R2 exception, because Faber was paid after his termination date","An R1 exception, because terminated employees are removed from the HR master file at termination","An exception only if the payment exceeds his normal semi-monthly pay"],
 (4,6): ["Account 7720, because two employees at the same address share it","Account 4411: pay for three payees, including one not in the HR file","Hale, because paying an employee on unpaid leave is the largest single exception","Cortez and Jonas, because terminated employees are the most common payroll fraud"],
 (4,7): ["Accept the supervisor's explanation and confirm with HR that Kerr's hiring paperwork is still pending","Obtain hiring and tax forms, verify identity and work performed, and identify the 4411 owner","Recompute Kerr's net pay from the approved pay rate and hours","Send Kerr a confirmation of December earnings at the address on file"],
 (4,9): ["Conclude they are fictitious, because shared accounts always indicate fraud","Corroborate the explanation with HR records and evidence that both work there before clearing it","Exclude them from the evaluation, because the payroll supervisor explained that they are married","Report them to those charged with governance as a fraud"],
 (4,10): ["An opportunity risk factor, plus possible fraud to communicate to an appropriate level of management","An inherent limitation of internal control in a small clinic, which needs no further audit action","A deficiency that matters only if the total flagged payments exceed performance materiality","An incentive or pressure fraud risk factor, because the supervisor is under deadline pressure from HR"],
 (5,3): ["Payments split to stay just below the $5,000 controller-approval threshold","Normal clustering, because many vendors' prices commonly begin with the digit 4","A data extraction error that dropped payments beginning with 5","Recurring rent payments of $4,250 per month to the company's landlord"],
 (5,5): ["Vendor A — many invoices dated the same day on 22 different dates","Vendor B — sequential invoice numbers across supposedly separate orders","Vendor C — added by the AP supervisor, who approves sub-$5,000 items","All other vendors — 55 payments with no unusual pattern noted"],
 (5,6): ["Propose an adjustment for the 108 excess payments beginning with the digit 4","Examine support and approvals for the drill-down payments, and verify Vendor C exists","Rerun the Benford test on a larger population that also includes 20X4 vendor payments","Conclude there is no misstatement, because each payment is below the approval threshold"],
 (5,7): ["Payments to new vendors added to the vendor master during the year","Recurring fixed amounts, such as rent and loan installments","Payments over $5,000 that the controller approved","Payments made by electronic funds transfer rather than check"],
 (5,8): ["Sufficient appropriate evidence that payments are misstated","A risk assessment result indicating where further procedures are needed","Evidence that the approval control operated effectively","A substantive analytical procedure that reduces the extent of tests of details"],
 (5,9): ["Occurrence of purchases and expenses","Completeness of accounts payable at year-end","Classification of expenses","Cutoff of purchases"],
 (6,3): ["Filter (a) excluded the payroll interface entries from the system go-live","The extract was run before the March period had been closed in the GL","Filter (b) excluded March journal lines that had blank account numbers","Debits and credits were transposed when the March payroll entries were extracted"],
 (6,4): ["Filter (a) excluded the December interface entries for year-end payroll","Nine post-closing entries were posted January 12–14, after the extract ran","Filter (b) excluded December lines with blank account numbers","The GL report double-counted December reversing entries posted on January 2"],
 (6,5): ["Filter (b) dropped the July credit line with no account, leaving its entry one-sided","The interface entries excluded in March included $1,250 of credits","Rounding differences arise when debits and credits are totaled separately in the extract","The post-closing entries contained a $1,250 unbalanced debit"],
 (6,6): ["Suitable, because the differences are small relative to total debits and below materiality","Not suitable yet: it omits post-closing and interface entries within the scope of JE testing","Suitable for the weekend and unusual-user tests, because only the post-closing test is affected","Not suitable, because IT, rather than the audit team, ran the extraction from the GL"],
 (6,7): ["Proceed with the extract and test the 36 missing entries manually at the end of the audit","Have IT re-extract without filters (a) and (b) after period 12 is final, then reconcile","Ask the controller to confirm in writing that no other entries were posted after January 10","Reduce the scope of JE testing to the periods that reconcile (all months except March and December)"],
 (6,8): ["The occurrence of the journal entries included in the extracted population","The completeness and accuracy of information produced by the entity","The authorization of the journal entries posted","The classification of entries among GL accounts"],
 (7,6): ["Obtain management's representation that the occupancy reports are accurate","Test the reliability of the occupancy data (controls over it or the data itself)","Compare the occupancy rates with the prior year's rates for each property","Nothing further, because the team tested controls over the rent roll and found them effective"],
 (7,7): ["Accept it, because parking income is a plausible and common reason for higher rental revenue","Corroborate and quantify the parking income, then investigate any unexplained remainder","Reject it and propose an adjustment for the full $57,300 difference to rental revenue","Lower the threshold for Riverbend to 1% and repeat the analytic"],
 (7,9): ["Using annual totals for all properties combined","Developing expectations by property and month, using monthly occupancy and rents","Raising the threshold to the lesser of $50,000 or 5%","Using last year's recorded revenue for each property, adjusted for general inflation"],
}
for (d, ri), opts in OVR.items():
    row = chunk["tbs"][d-1]["rows"][ri-1]
    assert row.get("o") and len(opts) == len(row["o"]), (d, ri)
    row["o"] = opts

# Deterministic shuffle of each dropdown's own choices so the correct position is spread across A–D.
import random, hashlib
for d, t in enumerate(chunk["tbs"]):
    for ri, row in enumerate(t["rows"]):
        if row.get("o") and not row.get("keepOrder"):
            rnd = random.Random(int(hashlib.md5(f"{d}-{ri}-{row['p']}".encode()).hexdigest()[:8], 16))
            idx = list(range(len(row["o"]))); rnd.shuffle(idx)
            row["o"] = [row["o"][i] for i in idx]; row["a"] = idx.index(row["a"])

out = pathlib.Path(__file__).resolve().parent.parent / "data" / "tbs_drill.js"
out.write_text("(window.AUD_DATA = window.AUD_DATA || []).push(" + json.dumps(chunk, ensure_ascii=False) + ");\n")
print("wrote", out, "TBS:", len(chunk["tbs"]), "cells:", sum(len(t["rows"]) for t in chunk["tbs"]))
print("T1 over", ov, "under", un, "| T2 diff", tot_diff, "| T6 flagged", tot_flag, "| T7", rb[1], rb[3], la[4], n_inv, tot_exp)

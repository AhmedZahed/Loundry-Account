import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  Banknote,
  BriefcaseBusiness,
  CalendarDays,
  Calculator,
  Check,
  CreditCard,
  Download,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Shirt,
  Wallet,
  X,
  Pencil,
  Trash2,
} from 'lucide-react';

type WeeklyRecord = {
  id: string;
  week: string;
  startDate: string;
  endDate: string;
  networkIncome: number;
  cashIncome: number;
  expenses: number;
};

type AdminAutoRole = 'final-profit' | 'ansar-allocation';
type AdminEntry = { id: string; name: string; amount: number; isExpense: boolean; autoRole?: AdminAutoRole };
type LedgerState = { weeks: WeeklyRecord[]; admin: AdminEntry[] };
type AppState = { activeMonth: string; months: Record<string, LedgerState> };
type EditorState =
  | { kind: 'week'; record?: WeeklyRecord }
  | { kind: 'admin'; entry?: AdminEntry }
  | null;

const STORAGE_KEY = 'laundry-desk-ledger-v2';
const LEGACY_STORAGE_KEY = 'laundry-desk-ledger-v1';
const INITIAL_MONTH = '2026-09';
const ADMIN_EXPENSE_NAMES = new Set(['أحمد', 'بابلو', 'راتب أحمد', 'راتب بابلو', 'الإيجار', 'الكهرباء', 'أبو ناصر']);
const PRINT_ADMIN_ORDER = [
  'الإيجار',
  'الكهرباء',
  'أبو ناصر',
  'راتب أحمد',
  'راتب بابلو',
  'أنصار',
  'مستحق لأنصار',
  'الربح / العجز',
  'متبقي من الكاش',
];
const normalizeAdminName = (name: string) => name.trim().replace(/\s+/g, ' ');
const normalizeAdminDisplayName = (name: string) => {
  const normalized = normalizeAdminName(name);
  if (normalized === 'أحمد') return 'راتب أحمد';
  if (normalized === 'بابلو') return 'راتب بابلو';
  return normalized;
};
const getAdminCategory = (entry: AdminEntry) => {
  if (entry.name === 'راتب أحمد' || entry.name === 'راتب بابلو') return 'راتب';
  if (entry.isExpense) return 'مصروف إداري';
  if (entry.name === 'متبقي من الكاش' && entry.amount < 0) return 'عجز';
  if (entry.autoRole) return 'محسوب تلقائياً';
  return 'رصيد مرجعي';
};
const isAdminAutoRole = (value: unknown): value is AdminAutoRole =>
  value === 'final-profit' || value === 'ansar-allocation';
function inferAdminAutoRole(name: string): AdminAutoRole | undefined {
  const normalized = normalizeAdminName(name).replace(/\s/g, '');
  if (normalized === 'الربح/العجز' || normalized === 'الربحوالعجز') return 'final-profit';
  if (normalized === 'أنصار' || normalized === 'مستحقلأنصار') return 'ansar-allocation';
  return undefined;
}
const isDefaultAdminExpense = (name: string) => ADMIN_EXPENSE_NAMES.has(normalizeAdminName(name));
const autoAdminEntries = (): AdminEntry[] => [
  { id: 'admin-auto-profit', name: 'الربح / العجز', amount: 0, isExpense: false, autoRole: 'final-profit' },
  { id: 'admin-auto-ansar', name: 'أنصار', amount: 0, isExpense: false, autoRole: 'ansar-allocation' },
  { id: 'admin-auto-due-ansar', name: 'مستحق لأنصار', amount: 0, isExpense: false, autoRole: 'ansar-allocation' },
];
const emptyLedger = (): LedgerState => ({ weeks: [], admin: autoAdminEntries() });
const seedData: LedgerState = {
  weeks: [
    { id: 'week-1', week: 'الأسبوع الأول', startDate: '26-09-01', endDate: '26-09-07', networkIncome: 3860, cashIncome: 475, expenses: 352 },
    { id: 'week-2', week: 'الأسبوع الثاني', startDate: '26-09-08', endDate: '26-09-14', networkIncome: 2210, cashIncome: 205, expenses: 684 },
    { id: 'week-3', week: 'الأسبوع الثالث', startDate: '26-09-15', endDate: '26-09-21', networkIncome: 1940, cashIncome: 228, expenses: 417 },
    { id: 'week-4', week: 'الأسبوع الرابع', startDate: '26-09-22', endDate: '26-09-30', networkIncome: 3840, cashIncome: 431, expenses: 620 },
  ],
  admin: [
    { id: 'admin-1', name: 'راتب أحمد', amount: 500, isExpense: true },
    { id: 'admin-2', name: 'راتب بابلو', amount: 1500, isExpense: true },
    { id: 'admin-3', name: 'الإيجار', amount: 2000, isExpense: true },
    { id: 'admin-4', name: 'الكهرباء', amount: 1639, isExpense: true },
    { id: 'admin-5', name: 'متبقي من الكاش', amount: -734, isExpense: false },
    { id: 'admin-6', name: 'أنصار', amount: 3211, isExpense: false, autoRole: 'ansar-allocation' },
    { id: 'admin-7', name: 'أبو ناصر', amount: 3000, isExpense: true },
    { id: 'admin-8', name: 'الربح / العجز', amount: 3341, isExpense: false, autoRole: 'final-profit' },
    { id: 'admin-9', name: 'مستحق لأنصار', amount: 3211, isExpense: false, autoRole: 'ansar-allocation' },
  ],
};

const formatAmount = (value: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
const isMonthKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const isLedgerState = (value: unknown): value is LedgerState =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as LedgerState).weeks) &&
  Array.isArray((value as LedgerState).admin);
const formatMonthName = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('ar', { calendar: 'gregory', numberingSystem: 'latn', month: 'long' })
    .format(new Date(year, monthNumber - 1, 1));
};
const formatMonth = (month: string) => {
  const [year] = month.split('-');
  return `${formatMonthName(month)} ${year}`;
};
function normalizeLedger(ledger: LedgerState): LedgerState {
  const admin = ledger.admin.map((entry) => {
    const name = normalizeAdminDisplayName(entry.name);
    const autoRole = isAdminAutoRole(entry.autoRole) ? entry.autoRole : inferAdminAutoRole(entry.name);
    return {
      ...entry,
      name,
      isExpense: autoRole ? false : typeof entry.isExpense === 'boolean' ? entry.isExpense : isDefaultAdminExpense(name),
      ...(autoRole ? { autoRole } : {}),
    };
  });
  for (const template of autoAdminEntries()) {
    if (!admin.some((entry) => entry.autoRole === template.autoRole && (template.autoRole !== 'ansar-allocation' || entry.name === template.name))) {
      admin.push(template);
    }
  }
  return {
    ...ledger,
    admin,
    weeks: ledger.weeks.map((row) =>
      row.id === 'week-4' && row.startDate === '26-09-22' && row.endDate === '26-09-07'
        ? { ...row, endDate: '26-09-30' }
        : row,
    ),
  };
}
const makeId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function readSavedState(): AppState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<AppState>;
      if (isMonthKey(parsed.activeMonth) && parsed.months && typeof parsed.months === 'object') {
        const months: Record<string, LedgerState> = {};
        for (const [month, data] of Object.entries(parsed.months)) {
          if (isMonthKey(month) && isLedgerState(data)) months[month] = normalizeLedger(data);
        }
        months[parsed.activeMonth] ??= emptyLedger();
        return { activeMonth: parsed.activeMonth, months };
      }
    }

    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as unknown;
      if (isLedgerState(parsed)) {
        return {
          activeMonth: INITIAL_MONTH,
          months: { [INITIAL_MONTH]: normalizeLedger(parsed) },
        };
      }
    }
  } catch {
    // Recover with the source month if stored data is unavailable or malformed.
  }
  return { activeMonth: INITIAL_MONTH, months: { [INITIAL_MONTH]: seedData } };
}

function App() {
  const [book, setBook] = useState<AppState>(readSavedState);
  const activeMonth = book.activeMonth;
  const ledger = book.months[activeMonth] ?? emptyLedger();
  const [editor, setEditor] = useState<EditorState>(null);
  const [toast, setToast] = useState('');
  const printMonth = activeMonth === INITIAL_MONTH ? formatMonth('2026-10') : formatMonth(activeMonth);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(book));
  }, [book]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const totals = useMemo(
    () =>
      ledger.weeks.reduce(
        (sum, row) => {
          sum.network += Number(row.networkIncome) || 0;
          sum.cash += Number(row.cashIncome) || 0;
          sum.expenses += Number(row.expenses) || 0;
          return sum;
        },
        { network: 0, cash: 0, expenses: 0 },
      ),
    [ledger.weeks],
  );
  const income = totals.network + totals.cash;
  const remainingCash = totals.cash - totals.expenses;
  const net = income - totals.expenses;
  const cashDeficitCoveredByAnsar = Math.max(0, -remainingCash);
  const adminExpenseTotal = ledger.admin.reduce(
    (sum, entry) => sum + (entry.isExpense ? Number(entry.amount) || 0 : 0),
    0,
  );
  const adminAdjustedProfit = net - adminExpenseTotal + cashDeficitCoveredByAnsar;
  const displayAdmin = ledger.admin.map((entry) =>
    entry.autoRole ? { ...entry, amount: adminAdjustedProfit } : entry,
  );
  const printAdmin = displayAdmin
    .map((entry, originalIndex) => ({
      entry,
      originalIndex,
      order: PRINT_ADMIN_ORDER.indexOf(entry.name),
    }))
    .sort((left, right) =>
      (left.order < 0 ? PRINT_ADMIN_ORDER.length : left.order) -
        (right.order < 0 ? PRINT_ADMIN_ORDER.length : right.order) ||
      left.originalIndex - right.originalIndex,
    )
    .map(({ entry }) => entry);
  const networkDifference = activeMonth === INITIAL_MONTH ? 11980 - totals.network : 0;

  function setLedger(update: (current: LedgerState) => LedgerState) {
    setBook((current) => {
      const currentLedger = current.months[current.activeMonth] ?? emptyLedger();
      return {
        ...current,
        months: {
          ...current.months,
          [current.activeMonth]: update(currentLedger),
        },
      };
    });
  }

  function changeMonth(month: string) {
    if (!isMonthKey(month)) return;
    setBook((current) => ({
      activeMonth: month,
      months: current.months[month]
        ? current.months
        : { ...current.months, [month]: emptyLedger() },
    }));
    setToast(`تم فتح حسابات ${formatMonth(month)}`);
  }

  function saveWeek(record: WeeklyRecord) {
    setLedger((current) => {
      const exists = current.weeks.some((item) => item.id === record.id);
      const weeks = exists
        ? current.weeks.map((item) => (item.id === record.id ? record : item))
        : [...current.weeks, record];
      return { ...current, weeks };
    });
    setEditor(null);
    setToast('تم حفظ بيانات الأسبوع');
  }

  function saveAdmin(entry: AdminEntry) {
    const name = normalizeAdminDisplayName(entry.name);
    const autoRole = inferAdminAutoRole(name);
    const savedEntry = {
      ...entry,
      name,
      autoRole,
      isExpense: autoRole ? false : entry.isExpense,
    };
    setLedger((current) => {
      const exists = current.admin.some((item) => item.id === entry.id);
      const admin = exists
        ? current.admin.map((item) => (item.id === entry.id ? savedEntry : item))
        : [...current.admin, savedEntry];
      return { ...current, admin };
    });
    setEditor(null);
    setToast('تم حفظ القيد الإداري');
  }

  function deleteWeek(record: WeeklyRecord) {
    if (!window.confirm(`هل تريد حذف ${record.week}؟ لا يمكن التراجع عن هذا الإجراء.`)) return;
    setLedger((current) => ({ ...current, weeks: current.weeks.filter((item) => item.id !== record.id) }));
    setToast('تم حذف الأسبوع');
  }

  function deleteAdmin(entry: AdminEntry) {
    if (!window.confirm(`هل تريد حذف قيد «${entry.name}»؟ لا يمكن التراجع عن هذا الإجراء.`)) return;
    setLedger((current) => ({ ...current, admin: current.admin.filter((item) => item.id !== entry.id) }));
    setToast('تم حذف القيد الإداري');
  }

  function exportCsv() {
    const rows = [
      [`التقرير الأسبوعي — ${formatMonth(activeMonth)}`],
      ['الأسبوع', 'من', 'إلى', 'دخل الشبكة', 'الكاش قبل المصروفات', 'كامل الدخل', 'المصروفات من الكاش', 'الكاش بعد المصروفات', 'الربح / العجز'],
      ...ledger.weeks.map((row) => [
        row.week,
        row.startDate,
        row.endDate,
        row.networkIncome,
        row.cashIncome,
        Number(row.networkIncome) + Number(row.cashIncome),
        row.expenses,
        Number(row.cashIncome) - Number(row.expenses),
        Number(row.networkIncome) + Number(row.cashIncome) - Number(row.expenses),
      ]),
      ['الإجمالي', '', '', totals.network, totals.cash, income, totals.expenses, remainingCash, net],
      [],
      ['ملخص التسوية الإدارية'],
      ['ربح الأسابيع بعد المصروفات الأسبوعية', net],
      ['عجز الكاش الذي غطاه أنصار — لا يخصم من دخل الشبكة', cashDeficitCoveredByAnsar],
      ['مصروفات الإدارة المحددة', adminExpenseTotal],
      ['الربح / العجز بعد الإدارة وتغطية أنصار للكاش', adminAdjustedProfit],
      [],
      ['البند الإداري', 'التصنيف', 'المبلغ'],
      ...displayAdmin.map((row) => [row.name, getAdminCategory(row), row.amount]),
    ];
    const csv = '\uFEFF' + rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `حسابات-المغسلة-${activeMonth}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setToast('تم تجهيز ملف CSV');
  }

  function resetData() {
    if (!window.confirm(`استعادة بيانات ${formatMonth(activeMonth)}؟ سيتم استبدال تعديلات هذا الشهر.`)) return;
    setLedger(() => activeMonth === INITIAL_MONTH ? seedData : emptyLedger());
    setToast('تمت استعادة بيانات الشهر');
  }

  return (
    <main className="app-shell" dir="rtl" data-testid="page-accounting-dashboard">
      <section className="print-report" data-testid="print-report">
        <header className="print-report-header">
          <div>
            <div className="print-report-kicker">دفتر المغسلة · ملخص مالي</div>
            <h1>تقرير {printMonth}</h1>
          <p>ربح الأسابيع = كامل الدخل − المصروفات الأسبوعية؛ ثم تخصم مصروفات الإدارة المحددة من ربح الأسابيع.</p>
          </div>
          <div className="print-report-period">{printMonth}</div>
        </header>

        <div className="print-summary-grid">
          <PrintSummaryItem label="كامل الدخل" amount={income} testId="print-total-income" />
          <PrintSummaryItem label="دخل الشبكة" amount={totals.network} testId="print-network-income" />
          <PrintSummaryItem label="إجمالي دخل الكاش" amount={totals.cash} testId="print-cash-income" />
          <PrintSummaryItem label="المصروفات الأسبوعية · من الكاش" amount={totals.expenses} testId="print-weekly-expenses" />
          <PrintSummaryItem label={remainingCash < 0 ? 'عجز الكاش' : 'المتبقي من الكاش'} amount={remainingCash} mode="cash" testId="print-cash-balance" />
          <PrintSummaryItem label="الربح / العجز" amount={net} mode="profit" testId="print-weekly-net" />
        </div>

        <div className="print-admin-settlement" data-testid="print-admin-settlement">
          <div><span>مصروفات الإدارة المحددة</span><strong>{formatAmount(adminExpenseTotal)} ر.س</strong></div>
          <div><span>الناتج بعد الإدارة وتغطية أنصار</span><NetAmount amount={adminAdjustedProfit} currency testId="print-final-admin-result" /></div>
        </div>

        <section className="print-admin-section" aria-labelledby="print-admin-title">
          <div className="print-admin-heading">
            <h2 id="print-admin-title">التقرير المالي لشهر {printMonth}</h2>
            <span>عجز الكاش يغطّيه أنصار دون خصمه من الشبكة</span>
          </div>
          {displayAdmin.length === 0 ? (
            <p className="print-empty">لا توجد بنود إدارية مسجلة لهذا الشهر.</p>
          ) : (
            <table className="print-admin-table">
              <thead><tr><th>البند الإداري</th><th>التصنيف</th><th>المبلغ</th></tr></thead>
              <tbody>
                {printAdmin.map((entry) => (
                  <tr className={`${entry.name.includes('كهرباء') ? 'print-electricity ' : ''}${entry.isExpense ? 'print-admin-expense' : ''}`} key={entry.id} data-testid={`print-admin-row-${entry.id}`}>
                    <td>{entry.name}</td>
                    <td>{getAdminCategory(entry)}</td>
                    <td><bdi className={entry.amount < 0 ? 'print-negative' : ''}>{formatAmount(entry.amount)} ر.س</bdi></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <footer className="print-report-footer">
          المصروفات الإدارية المحددة تخصم من ربح الأسابيع · الناتج النهائي يُسند لأنصار ومستحق لأنصار.
        </footer>
      </section>

      <header className="topline">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true"><Shirt size={24} strokeWidth={1.8} /></div>
          <div>
            <div className="brand-name">دفتر المغسلة</div>
            <div className="brand-sub">حسابات يومية واضحة، أسبوعاً بعد أسبوع</div>
          </div>
        </div>
        <div className="top-actions">
          <label className="period-chip" data-testid="text-period-label" title="اضغط هنا لاختيار شهر الحسابات">
            <span>{activeMonth.split('-')[0]}</span><span aria-hidden="true">·</span><span>{formatMonthName(activeMonth)}</span>
            <CalendarDays className="period-icon" size={14} aria-hidden="true" />
            <input type="month" className="month-picker" value={activeMonth} onChange={(event) => changeMonth(event.target.value)} aria-label="اختر شهر الحسابات" data-testid="input-report-month" />
          </label>
          <button className="secondary-button" type="button" onClick={exportCsv} data-testid="button-export-csv" aria-label="تصدير CSV">
            <Download size={16} /><span>تصدير CSV</span>
          </button>
          <button className="icon-button" type="button" onClick={() => window.print()} data-testid="button-print-report" aria-label="طباعة التقرير" title="طباعة التقرير">
            <Printer size={17} />
          </button>
        </div>
      </header>

      <section className="hero" aria-labelledby="page-title">
        <div className="hero-copy">
          <div className="eyebrow">دفتر الحسابات / ملخص الشهر</div>
          <h1 id="page-title">{formatMonth(activeMonth)}، على الحساب.</h1>
          <p>كل ما دخل، وكل ما خرج — مرتباً لتراجع أرقامك بثقة.</p>
        </div>
        <div className="hero-side" data-testid="summary-month-net">
          <small>{net < 0 ? 'عجز الشهر حتى الآن' : net > 0 ? 'ربح الشهر حتى الآن' : 'نتيجة الشهر'}</small>
          <NetAmount amount={net} className="hero-net" testId="text-month-net" />
          <span>ر.س · محسوب من بيانات الأسابيع</span>
        </div>
      </section>

      <section className="summary-grid" aria-label="ملخص الأداء" data-testid="summary-accounting">
        <Metric title="إجمالي الدخل" amount={income} icon={<ArrowDownLeft size={16} />} color="186 46% 28%" testId="metric-total-income" />
        <Metric title="دخل الشبكة" amount={totals.network} icon={<CreditCard size={16} />} color="206 42% 47%" testId="metric-network-income" />
        <Metric title="إجمالي دخل الكاش" amount={totals.cash} icon={<Wallet size={16} />} color="34 71% 48%" testId="metric-cash-income" />
        <Metric title={remainingCash < 0 ? 'عجز الكاش (غطاه أنصار)' : 'المتبقي من الكاش'} amount={remainingCash} icon={<Banknote size={16} />} color="34 71% 48%" testId="metric-cash-balance" highlightBalance />
        <Metric title="المصروفات" amount={totals.expenses} icon={<ReceiptText size={16} />} color="11 53% 55%" testId="metric-expenses" />
      </section>

      {networkDifference !== 0 && (
        <aside className="review-note" role="note" data-testid="notice-network-review">
          <AlertTriangle size={17} />
          <span>
            <strong>للمراجعة:</strong> الرقم الإجمالي للشبكة في المصدر هو <bdi className="number">11,980 ر.س</bdi>،
            بينما مجموع دخل الشبكة في الأسابيع هو <bdi className="number">{formatAmount(totals.network)} ر.س</bdi>.
            يوجد فرق قدره <bdi className="number">{formatAmount(Math.abs(networkDifference))} ر.س</bdi>. الرقم الإجمالي للمصدر للمراجعة فقط ولا يدخل في الحسابات.
          </span>
        </aside>
      )}

      <section className="section" aria-labelledby="weekly-title">
        <div className="section-head">
          <div className="section-title-wrap">
            <div className="section-mark"><Calculator size={18} /></div>
            <div>
              <h2 className="section-title" id="weekly-title">الحساب الأسبوعي</h2>
              <div className="section-description">الربح الأسبوعي = كامل الدخل − المصروفات · عجز الكاش يغطيه أنصار ولا يُخصم من دخل الشبكة</div>
            </div>
          </div>
          <button className="primary-button" type="button" onClick={() => setEditor({ kind: 'week' })} data-testid="button-add-week">
            <Plus size={16} /> إضافة أسبوع
          </button>
        </div>
        <div className="table-panel" data-testid="weekly-records">
          {ledger.weeks.length === 0 ? (
            <EmptyState title="لا توجد أسابيع مسجلة" description="أضف أول أسبوع لبدء متابعة الإيرادات والمصروفات." />
          ) : (
            <>
              <div className="table-scroll">
                <table>
                  <thead><tr>
                    <th>الأسبوع</th><th>الفترة</th><th>دخل الشبكة</th><th>الكاش قبل المصروفات</th><th>كامل الدخل</th><th>المصروفات من الكاش</th><th>الكاش بعد المصروفات</th><th>الربح / العجز</th><th>إجراءات</th>
                  </tr></thead>
                  <tbody>
                    {ledger.weeks.map((row) => {
                      const rowIncome = Number(row.networkIncome) + Number(row.cashIncome);
                      const rowCashBalance = Number(row.cashIncome) - Number(row.expenses);
                      const rowNet = rowIncome - Number(row.expenses);
                      return (
                        <tr key={row.id} data-testid={`row-week-${row.id}`}>
                          <td className="week-name">{row.week}</td>
                          <td><span className="date-range">{row.startDate} — {row.endDate}</span></td>
                          <td className="number">{formatAmount(row.networkIncome)}</td>
                          <td className="number">{formatAmount(row.cashIncome)}</td>
                          <td className="number">{formatAmount(rowIncome)}</td>
                          <td className="number">{formatAmount(row.expenses)}</td>
                          <td><NetAmount amount={rowCashBalance} positiveLabel="متبقي" negativeLabel="عجز" balancedLabel="صفر" testId={`text-week-cash-balance-${row.id}`} /></td>
                          <td><NetAmount amount={rowNet} testId={`text-week-net-${row.id}`} /></td>
                          <td>
                            <div className="actions-cell">
                              <button className="row-action" type="button" aria-label={`تعديل ${row.week}`} title="تعديل" onClick={() => setEditor({ kind: 'week', record: row })} data-testid={`button-edit-week-${row.id}`}><Pencil size={15} /></button>
                              <button className="row-action delete" type="button" aria-label={`حذف ${row.week}`} title="حذف" onClick={() => deleteWeek(row)} data-testid={`button-delete-week-${row.id}`}><Trash2 size={15} /></button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="total-row" data-testid="row-weekly-total">
                      <td>الإجمالي</td><td>كل الأسابيع</td><td className="number">{formatAmount(totals.network)}</td><td className="number">{formatAmount(totals.cash)}</td><td className="number">{formatAmount(income)}</td><td className="number">{formatAmount(totals.expenses)}</td><td><NetAmount amount={remainingCash} positiveLabel="متبقي" negativeLabel="عجز" balancedLabel="صفر" testId="text-total-cash-balance" /></td><td><NetAmount amount={net} testId="text-weekly-net-total" /></td><td>ر.س</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="mobile-records">
                {ledger.weeks.map((row) => {
                  const rowIncome = Number(row.networkIncome) + Number(row.cashIncome);
                  const rowCashBalance = Number(row.cashIncome) - Number(row.expenses);
                  const rowNet = rowIncome - Number(row.expenses);
                  return (
                    <article className="mobile-week" key={row.id} data-testid={`mobile-row-week-${row.id}`}>
                      <div className="mobile-week-head">
                        <span className="week-name">{row.week}</span>
                        <div className="actions-cell">
                          <button className="row-action" type="button" aria-label={`تعديل ${row.week}`} onClick={() => setEditor({ kind: 'week', record: row })} data-testid={`mobile-button-edit-week-${row.id}`}><Pencil size={14} /></button>
                          <button className="row-action delete" type="button" aria-label={`حذف ${row.week}`} onClick={() => deleteWeek(row)} data-testid={`mobile-button-delete-week-${row.id}`}><Trash2 size={14} /></button>
                        </div>
                      </div>
                      <div className="mobile-week-details">
                        <MobileDetail label="الفترة" value={`${row.startDate} — ${row.endDate}`} />
                        <MobileDetail label="دخل الشبكة" value={formatAmount(row.networkIncome)} />
                        <MobileDetail label="الكاش قبل المصروفات" value={formatAmount(row.cashIncome)} />
                        <MobileDetail label="كامل الدخل" value={formatAmount(rowIncome)} />
                        <MobileDetail label="المصروفات من الكاش" value={formatAmount(row.expenses)} />
                        <MobileDetail label="الكاش بعد المصروفات" value={<NetAmount amount={rowCashBalance} positiveLabel="متبقي" negativeLabel="عجز" balancedLabel="صفر" testId={`mobile-text-week-cash-balance-${row.id}`} />} />
                      </div>
                      <div className="mobile-total"><span>ربح الأسبوع / العجز</span><NetAmount amount={rowNet} currency testId={`mobile-text-week-net-${row.id}`} /></div>
                    </article>
                  );
                })}
                <div className="mobile-week mobile-total"><span>{net < 0 ? 'عجز الشهر' : net > 0 ? 'ربح الشهر' : 'تعادل الشهر'} · كامل الدخل {formatAmount(income)} − المصروفات {formatAmount(totals.expenses)}</span><NetAmount amount={net} currency testId="mobile-text-month-net" /></div>
              </div>
            </>
          )}
        </div>
      </section>

      <section className="section" aria-labelledby="ledger-title">
        <div className="section-head">
          <div className="section-title-wrap">
            <div className="section-mark"><BriefcaseBusiness size={18} /></div>
            <div>
              <h2 className="section-title" id="ledger-title">السجل الإداري</h2>
              <div className="section-description">عجز الكاش تغطية من أنصار؛ مصروفات الإدارة تخصم من ربح الأسابيع ثم يُحدّث مستحق أنصار</div>
            </div>
          </div>
          <button className="primary-button" type="button" onClick={() => setEditor({ kind: 'admin' })} data-testid="button-add-admin-entry">
            <Plus size={16} /> إضافة قيد
          </button>
        </div>
        <div className="admin-settlement" data-testid="admin-settlement">
          <div className="admin-settlement-item">
            <span>عجز الكاش المغطى من أنصار</span>
            <strong data-testid="text-ansar-cash-support">{formatAmount(cashDeficitCoveredByAnsar)} <small>ر.س</small></strong>
          </div>
          <div className="admin-settlement-item">
            <span>مصروفات الإدارة المحددة</span>
            <strong data-testid="text-admin-expense-total">{formatAmount(adminExpenseTotal)} <small>ر.س</small></strong>
          </div>
          <div className={`admin-settlement-item admin-settlement-result${adminAdjustedProfit < 0 ? ' deficit' : adminAdjustedProfit > 0 ? ' profit' : ''}`}>
            <span>الربح / العجز بعد الإدارة وتغطية أنصار</span>
            <NetAmount amount={adminAdjustedProfit} currency testId="text-admin-adjusted-profit" />
          </div>
        </div>
        <div className="ledger-card" data-testid="administrative-ledger">
          <div className="ledger-grid">
            {displayAdmin.map((entry) => (
              <article className={`ledger-entry${entry.autoRole ? ' ledger-entry-auto' : ''}`} key={entry.id} data-testid={`row-admin-${entry.id}`}>
                <div>
                  <div className="ledger-entry-name">{entry.name}</div>
                  {entry.autoRole === 'final-profit' ? (
                    <NetAmount amount={entry.amount} currency testId={`text-admin-amount-${entry.id}`} />
                  ) : (
                    <span className={`ledger-entry-value${entry.amount < 0 ? ' negative' : ''}`} data-testid={`text-admin-amount-${entry.id}`}>
                      {entry.amount < 0 ? '−' : ''}{formatAmount(Math.abs(entry.amount))}<span className="metric-unit">ر.س</span>
                    </span>
                  )}
                  <div className="ledger-entry-tags">
                    {entry.isExpense && <span className="admin-tag admin-tag-expense">مصروف إداري</span>}
                    {entry.autoRole && <span className="admin-tag admin-tag-auto">محسوب تلقائياً</span>}
                    {!entry.isExpense && !entry.autoRole && <span className="admin-tag admin-tag-reference">رصيد مرجعي</span>}
                  </div>
                </div>
                {!entry.autoRole && <div className="ledger-actions">
                  <button className="row-action" type="button" aria-label={`تعديل ${entry.name}`} title="تعديل" onClick={() => setEditor({ kind: 'admin', entry })} data-testid={`button-edit-admin-${entry.id}`}><Pencil size={14} /></button>
                  <button className="row-action delete" type="button" aria-label={`حذف ${entry.name}`} title="حذف" onClick={() => deleteAdmin(entry)} data-testid={`button-delete-admin-${entry.id}`}><Trash2 size={14} /></button>
                </div>}
              </article>
            ))}
          </div>
          {ledger.admin.length > 0 && (
            <div className="ledger-footer" data-testid="admin-ledger-footer">
              <span>المصروفات المحددة تخصم من ربح الأسابيع، وعجز الكاش الذي غطاه أنصار يضاف للتسوية</span>
              <strong>{formatAmount(ledger.admin.length)} <span className="metric-unit">بنود</span></strong>
            </div>
          )}
        </div>
      </section>

      <footer className="footer-note">
        <span>الأرقام الأسبوعية تُحسب مباشرة من الإدخالات المحفوظة.</span>
        <span className="saved-state"><i className="saved-dot" /> محفوظ تلقائياً على هذا الجهاز</span>
        <button className="row-action" type="button" onClick={resetData} aria-label="استعادة بيانات البداية" title="استعادة بيانات البداية" data-testid="button-reset-data"><RefreshCw size={15} /></button>
      </footer>

      {editor && <EditorModal key={`${editor.kind}-${editor.kind === 'week' ? editor.record?.id ?? 'new' : editor.entry?.id ?? 'new'}`} editor={editor} onCancel={() => setEditor(null)} onSaveWeek={saveWeek} onSaveAdmin={saveAdmin} />}
      {toast && <div className="toast" role="status" data-testid="status-toast"><Check size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />{toast}</div>}
    </main>
  );
}

function Metric({ title, amount, icon, color, testId, highlightBalance = false }: { title: string; amount: number; icon: ReactNode; color: string; testId: string; highlightBalance?: boolean }) {
  return (
    <article className="summary-card" style={{ '--tile': color } as CSSProperties} data-testid={testId}>
      <div className="metric-head"><span>{title}</span><span className="metric-icon">{icon}</span></div>
      {highlightBalance ? (
        <NetAmount amount={amount} currency positiveLabel="متبقي" negativeLabel="عجز" balancedLabel="صفر" className="metric-net-amount" testId={`${testId}-value`} />
      ) : (
        <strong className="metric-value" data-testid={`${testId}-value`}>{formatAmount(amount)}<span className="metric-unit">ر.س</span></strong>
      )}
    </article>
  );
}

function PrintSummaryItem({ label, amount, mode = 'plain', testId }: { label: string; amount: number; mode?: 'plain' | 'profit' | 'cash'; testId: string }) {
  return (
    <div className="print-summary-item" data-testid={testId}>
      <span>{label}</span>
      {mode === 'profit' ? (
        <NetAmount amount={amount} currency testId={`${testId}-value`} />
      ) : mode === 'cash' ? (
        <NetAmount amount={amount} currency positiveLabel="متبقي" negativeLabel="عجز" balancedLabel="صفر" testId={`${testId}-value`} />
      ) : (
        <strong className="print-plain-amount"><bdi>{formatAmount(amount)}</bdi><small>ر.س</small></strong>
      )}
    </div>
  );
}

function NetAmount({ amount, currency = false, className = '', testId, positiveLabel = 'ربح', negativeLabel = 'عجز', balancedLabel = 'تعادل' }: { amount: number; currency?: boolean; className?: string; testId: string; positiveLabel?: string; negativeLabel?: string; balancedLabel?: string }) {
  const state = amount > 0 ? 'profit' : amount < 0 ? 'deficit' : 'balanced';
  const label = state === 'profit' ? positiveLabel : state === 'deficit' ? negativeLabel : balancedLabel;

  return (
    <span className={`net-amount net-${state} ${className}`} data-testid={testId}>
      <bdi className="net-amount-value">
        {formatAmount(amount)}{currency && <span className="net-currency">ر.س</span>}
      </bdi>
      <small className="net-amount-label">{label}</small>
    </span>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="empty-state" data-testid="empty-state">
      <Wallet size={23} />
      <strong>{title}</strong>
      <span>{description}</span>
    </div>
  );
}

function MobileDetail({ label, value }: { label: string; value: ReactNode }) {
  return <div className="mobile-detail"><small>{label}</small><strong>{value}</strong></div>;
}

function EditorModal({
  editor,
  onCancel,
  onSaveWeek,
  onSaveAdmin,
}: {
  editor: Exclude<EditorState, null>;
  onCancel: () => void;
  onSaveWeek: (record: WeeklyRecord) => void;
  onSaveAdmin: (entry: AdminEntry) => void;
}) {
  const isWeek = editor.kind === 'week';
  const weekRecord = isWeek ? editor.record : undefined;
  const adminEntry = editor.kind === 'admin' ? editor.entry : undefined;
  const [week, setWeek] = useState(weekRecord?.week ?? '');
  const [startDate, setStartDate] = useState(weekRecord?.startDate ?? '');
  const [endDate, setEndDate] = useState(weekRecord?.endDate ?? '');
  const [network, setNetwork] = useState(String(weekRecord?.networkIncome ?? ''));
  const [cash, setCash] = useState(String(weekRecord?.cashIncome ?? ''));
  const [expenses, setExpenses] = useState(String(weekRecord?.expenses ?? ''));
  const [name, setName] = useState(adminEntry?.name ?? '');
  const [amount, setAmount] = useState(String(adminEntry?.amount ?? ''));
  const [isExpense, setIsExpense] = useState(
    adminEntry?.isExpense ?? isDefaultAdminExpense(adminEntry?.name ?? ''),
  );
  const [expenseTouched, setExpenseTouched] = useState(Boolean(adminEntry));
  const [error, setError] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isWeek) {
      const numericValues = [network, cash, expenses].map(Number);
      if (!week.trim() || !startDate.trim() || !endDate.trim()) {
        setError('يرجى إدخال اسم الأسبوع وتاريخي البداية والنهاية.');
        return;
      }
      if (numericValues.some((value) => !Number.isFinite(value) || value < 0)) {
        setError('أدخل أرقاماً صحيحة غير سالبة للشبكة والكاش والمصروفات.');
        return;
      }
      onSaveWeek({
        id: weekRecord?.id ?? makeId(),
        week: week.trim(),
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        networkIncome: numericValues[0],
        cashIncome: numericValues[1],
        expenses: numericValues[2],
      });
      return;
    }
    const parsedAmount = Number(amount);
    if (!name.trim()) {
      setError('يرجى إدخال اسم القيد.');
      return;
    }
    if (amount.trim() === '' || !Number.isFinite(parsedAmount)) {
      setError('أدخل مبلغاً رقمياً صحيحاً، ويمكن استخدام قيمة سالبة.');
      return;
    }
    onSaveAdmin({ id: adminEntry?.id ?? makeId(), name: name.trim(), amount: parsedAmount, isExpense });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <form className="editor-modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="editor-title" data-testid="form-editor">
        <div className="modal-top">
          <div>
            <h2 id="editor-title">{isWeek ? (weekRecord ? 'تعديل بيانات الأسبوع' : 'إضافة أسبوع جديد') : (adminEntry ? 'تعديل القيد الإداري' : 'إضافة قيد إداري')}</h2>
            <p>{isWeek ? 'حدّث الأرقام؛ كامل الدخل والربح سيُحسبان تلقائياً.' : 'حدد المصروف الإداري ليُخصم من ربح الأسابيع ويُحدّث مبلغ أنصار تلقائياً.'}</p>
          </div>
          <button type="button" className="icon-button" aria-label="إغلاق" onClick={onCancel} data-testid="button-close-editor"><X size={17} /></button>
        </div>
        {isWeek ? (
          <div className="field-grid">
            <Field label="اسم الأسبوع" full><input autoFocus type="text" value={week} onChange={(event) => setWeek(event.target.value)} placeholder="مثال: الأسبوع الخامس" data-testid="input-week-name" /></Field>
            <Field label="من"><input type="text" dir="ltr" value={startDate} onChange={(event) => setStartDate(event.target.value)} placeholder="26-09-01" data-testid="input-week-start" /></Field>
            <Field label="إلى"><input type="text" dir="ltr" value={endDate} onChange={(event) => setEndDate(event.target.value)} placeholder="26-09-07" data-testid="input-week-end" /></Field>
            <Field label="دخل الشبكة (ر.س)"><input type="number" min="0" step="0.01" value={network} onChange={(event) => setNetwork(event.target.value)} placeholder="0" data-testid="input-week-network" /></Field>
            <Field label="الكاش (ر.س)"><input type="number" min="0" step="0.01" value={cash} onChange={(event) => setCash(event.target.value)} placeholder="0" data-testid="input-week-cash" /></Field>
            <Field label="المصروفات (ر.س)" full><input type="number" min="0" step="0.01" value={expenses} onChange={(event) => setExpenses(event.target.value)} placeholder="0" data-testid="input-week-expenses" /></Field>
          </div>
        ) : (
          <div className="field-grid">
            <Field label="اسم البند" full><input autoFocus type="text" value={name} onChange={(event) => {
              const nextName = event.target.value;
              setName(nextName);
              if (!expenseTouched) setIsExpense(isDefaultAdminExpense(nextName));
            }} placeholder="مثال: مستحقات" data-testid="input-admin-name" /></Field>
            <Field label="المبلغ (ر.س)" full><input type="number" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" data-testid="input-admin-amount" /></Field>
            <label className="admin-expense-toggle full">
              <input type="checkbox" checked={isExpense} onChange={(event) => {
                setExpenseTouched(true);
                setIsExpense(event.target.checked);
              }} data-testid="input-admin-is-expense" />
              <span>
                <strong>احتساب البند ضمن مصروفات الإدارة</strong>
                <small>سيُخصم المبلغ من ربح الأسابيع ويُحدّث الربح/العجز وأنصار تلقائياً.</small>
              </span>
            </label>
          </div>
        )}
        {error && <div className="form-error" role="alert" data-testid="status-form-error">{error}</div>}
        <div className="modal-actions">
          <button className="primary-button" type="submit" data-testid="button-save-entry"><Check size={16} /> حفظ التغييرات</button>
          <button className="secondary-button" type="button" onClick={onCancel} data-testid="button-cancel-editor">إلغاء</button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, full, children }: { label: string; full?: boolean; children: ReactNode }) {
  return <div className={`field${full ? ' full' : ''}`}><label>{label}</label>{children}</div>;
}

export default App;

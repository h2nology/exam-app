import { useEffect, useState, type ReactNode } from "react";
import { zhCN } from "react-day-picker/locale";
import { toast } from "sonner";
import {
  BookOpenIcon, CalendarIcon, CheckIcon, ChevronDownIcon, CircleCheckIcon, CircleXIcon, FlagIcon, FlameIcon, InboxIcon,
  InfoIcon, LanguagesIcon, MenuIcon, MoonIcon, PencilIcon, SunIcon, TimerIcon, TriangleAlertIcon, TrophyIcon, XIcon,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { themes } from "@/theme-info";

type Lang = "zh-CN" | "ja" | "en";
const LANGS: { id: Lang; label: string }[] = [{ id: "zh-CN", label: "中文" }, { id: "ja", label: "日本語" }, { id: "en", label: "English" }];

/* 原创示例题，仅用于预览 */
const QUESTION: Record<Lang, { stem: string; options: string[]; why: string }> = {
  "zh-CN": {
    stem: "某公司要用 Amazon Bedrock 构建客服助手，回答必须依据公司内部文档，并在文档更新后尽快反映新内容。哪种做法的运维工作量最少？",
    options: ["每次文档更新后，重新微调基础模型", "使用 Amazon Bedrock Knowledge Bases，并在文档更新后同步数据源", "把全部文档写进每次请求的提示词", "在 Amazon EC2 上自行搭建向量数据库和检索程序"],
    why: "Knowledge Bases 托管了切分、向量化和检索，文档更新后只需同步数据源。微调不适合频繁变化的事实，自行搭建则需要更多运维。",
  },
  ja: {
    stem: "ある企業が Amazon Bedrock でカスタマーサポート用アシスタントを構築します。回答は社内文書に基づき、文書の更新後は速やかに新しい内容を反映する必要があります。運用の手間が最も少ない方法はどれですか。",
    options: ["文書が更新されるたびに基盤モデルを再度ファインチューニングする", "Amazon Bedrock Knowledge Bases を使用し、文書の更新後にデータソースを同期する", "すべての文書を毎回のプロンプトに含める", "Amazon EC2 上にベクトルデータベースと検索プログラムを自前で構築する"],
    why: "Knowledge Bases は分割、ベクトル化、検索をマネージドで提供するため、文書の更新後はデータソースを同期するだけで済みます。",
  },
  en: {
    stem: "A company is building a customer support assistant with Amazon Bedrock. Answers must be grounded in internal documents and reflect document updates quickly. Which approach requires the LEAST operational effort?",
    options: ["Fine-tune the foundation model again after every document update", "Use Amazon Bedrock Knowledge Bases and sync the data source after updates", "Include every document in the prompt of each request", "Build a vector database and retrieval service on Amazon EC2"],
    why: "Knowledge Bases manages chunking, embedding, and retrieval, so an update only needs a data source sync.",
  },
};
const CORRECT = 1;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-20 space-y-4">
      <h2 id={`${id}-h`} className="text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Practice() {
  const [lang, setLang] = useState<Lang>("zh-CN");
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(12);
  const q = QUESTION[lang];
  const right = picked === String(CORRECT);
  const submit = () => { setBusy(true); setTimeout(() => { setBusy(false); setDone(true); }, 700); };
  const next = () => { setStep((s) => (s >= 20 ? 12 : s + 1)); setPicked(null); setDone(false); };
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">领域 1 · 基础模型集成</Badge>
            <Badge className="bg-highlight text-highlight-foreground"><FlameIcon />连续答对 5 题</Badge>
          </div>
          <ToggleGroup aria-label="题目语言" variant="outline" size="sm" value={[lang]} onValueChange={(v) => v[0] && setLang(v[0] as Lang)}>
            {LANGS.map((l) => <ToggleGroupItem key={l.id} value={l.id} lang={l.id}>{l.label}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>
        <Progress value={(step / 20) * 100} aria-label="练习进度" className="pt-2"><ProgressLabel>第 {step} / 20 题</ProgressLabel><ProgressValue /></Progress>
      </CardHeader>
      <CardContent key={step} className="motion-step space-y-4" lang={lang}>
        <p id="stem" className="text-base leading-relaxed font-medium">{q.stem}</p>
        <RadioGroup aria-labelledby="stem" value={picked} onValueChange={(v) => setPicked(v as string)} disabled={done}>
          {q.options.map((text, i) => {
            const good = done && i === CORRECT;
            const bad = done && !right && picked === String(i);
            return (
              <FieldLabel key={i} htmlFor={`o${i}`} className={good ? "border-success! bg-success/10!" : bad ? "border-destructive! bg-destructive/10!" : ""}>
                <Field orientation="horizontal">
                  <RadioGroupItem id={`o${i}`} value={String(i)} />
                  <FieldContent><FieldTitle className="leading-relaxed">{String.fromCharCode(65 + i)}. {text}</FieldTitle></FieldContent>
                  {good && <CircleCheckIcon aria-label="正确答案" className="motion-pop size-5 shrink-0 text-success" />}
                  {bad && <CircleXIcon aria-label="你的答案，错误" className="motion-pop size-5 shrink-0 text-destructive" />}
                </Field>
              </FieldLabel>
            );
          })}
        </RadioGroup>
        {done && (
          <Alert className={`motion-pop ${right ? "border-success text-success" : "border-destructive text-destructive"}`}>
            {right ? <TrophyIcon /> : <CircleXIcon />}
            <AlertTitle lang="zh-CN">{right ? "答对了！连续答对 6 题" : "还差一点，正确答案是 B"}</AlertTitle>
            <AlertDescription className="text-foreground">{q.why}</AlertDescription>
          </Alert>
        )}
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-2">
        <Button variant="ghost"><FlagIcon data-icon="inline-start" />标记</Button>
        {done ? <Button size="lg" onClick={next}>下一题</Button>
          : <Button size="lg" disabled={picked === null || busy} onClick={submit}>{busy && <Spinner data-icon="inline-start" />}{busy ? "提交中…" : "提交答案"}</Button>}
      </CardFooter>
    </Card>
  );
}

function ExamBar() {
  const [left, setLeft] = useState(5043);
  useEffect(() => { const t = setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000); return () => clearInterval(t); }, []);
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle>模拟考试 AIP-C01</CardTitle>
          <span role="timer" aria-label="剩余时间" className="inline-flex items-center gap-1.5 font-mono text-lg font-semibold tabular-nums"><TimerIcon aria-hidden className="size-4" />{p(Math.floor(left / 3600))}:{p(Math.floor(left / 60) % 60)}:{p(left % 60)}</span>
        </div>
        <CardDescription>已答 41 / 75 题，标记 3 题</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-8 gap-2" role="group" aria-label="题目列表">
          {Array.from({ length: 24 }, (_, i) => {
            const flag = [5, 13, 20].includes(i); const cur = i === 17; const ans = i < 17;
            return <Button key={i} size="sm" variant={cur ? "default" : ans ? "secondary" : "outline"} aria-current={cur || undefined} aria-label={`第 ${i + 1} 题${cur ? "，当前" : ans ? "，已答" : "，未答"}${flag ? "，已标记" : ""}`} className="relative px-0">{i + 1}{flag && <span aria-hidden className="absolute -top-1 -right-1 size-2.5 rounded-full border border-card bg-warning" />}</Button>;
          })}
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground"><span>实心：当前</span><span>浅色：已答</span><span>线框：未答</span><span className="inline-flex items-center gap-1"><span aria-hidden className="size-2 rounded-full bg-warning" />已标记</span></div>
      </CardContent>
      <CardFooter>
        <Dialog>
          <DialogTrigger render={<Button className="w-full" />}>交卷</DialogTrigger>
          <DialogContent showCloseButton={false}>
            <DialogHeader><DialogTitle>确定交卷吗？</DialogTitle><DialogDescription>还有 34 题没有作答，未作答会算错。交卷后不能再修改答案。</DialogDescription></DialogHeader>
            <DialogFooter><DialogClose render={<Button variant="outline" />}>继续答题</DialogClose><DialogClose render={<Button />}>确认交卷</DialogClose></DialogFooter>
          </DialogContent>
        </Dialog>
      </CardFooter>
    </Card>
  );
}

const DOMAINS = [["领域 1 · 模型集成与数据管理", 78], ["领域 2 · 实施与集成", 85], ["领域 3 · 安全与治理", 60], ["领域 4 · 运营效率与优化", 72], ["领域 5 · 测试与排障", 91]] as const;
const ROWS = [["Q-0142", "Bedrock Knowledge Bases 的数据同步", "领域 1", "中 日 英", "已发布"], ["Q-0143", "用 Guardrails 过滤个人信息", "领域 3", "中 日 英", "已发布"], ["Q-0144", "选择合适的向量存储", "领域 1", "中 英", "草稿"], ["Q-0145", "降低推理延迟的方法", "领域 4", "中 日 英", "已下架"]] as const;
const COLORS = [["background", "背景"], ["card", "表面"], ["primary", "主色"], ["secondary", "次要"], ["muted", "弱化底色"], ["accent", "强调底色"], ["highlight", "成就标记"], ["foreground", "正文"], ["muted-foreground", "次要文字"], ["border", "边框"], ["success", "成功"], ["warning", "警告"], ["destructive", "错误"], ["info", "信息"]] as const;
const NAV = [["practice", "答题"], ["colors", "颜色"], ["type", "文字"], ["buttons", "按钮"], ["forms", "表单"], ["data", "数据"], ["nav", "导航"], ["feedback", "反馈"], ["states", "状态"], ["motion", "动画"]] as const;
const DOMAIN_ITEMS = [{ label: "领域 1 · 模型集成与数据管理", value: "1" }, { label: "领域 2 · 实施与集成", value: "2" }, { label: "领域 3 · 安全与治理", value: "3" }];

function StatusBadge({ s }: { s: string }) {
  if (s === "已发布") return <Badge className="bg-success/12 text-success"><CheckIcon />{s}</Badge>;
  if (s === "草稿") return <Badge className="bg-warning/12 text-warning"><PencilIcon />{s}</Badge>;
  return <Badge variant="outline"><XIcon />{s}</Badge>;
}

export function ThemePreview({ id }: { id: string }) {
  const t = themes[id]!;
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [progress, setProgress] = useState(40);
  const [date, setDate] = useState<Date | undefined>(new Date(2027, 1, 20));
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); document.title = `主题：${t.name}`; }, [dark, t.name]);
  const go = (to: string) => document.getElementById(to)?.scrollIntoView({ block: "start" });
  return (
    <TooltipProvider>
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
          <span className="flex items-center gap-2 font-heading text-lg font-bold"><BookOpenIcon aria-hidden className="size-5 text-primary" />exam-app</span>
          <nav aria-label="页面内导航" className="ml-4 hidden gap-0.5 lg:flex">{NAV.map(([k, v], i) => <Button key={k} variant={i === 0 ? "secondary" : "ghost"} size="sm" aria-current={i === 0 ? "page" : undefined} onClick={() => go(k)}>{v}</Button>)}</nav>
          <div className="ml-auto flex items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="打开导航" />}><MenuIcon /></DropdownMenuTrigger>
              <DropdownMenuContent align="end">{NAV.map(([k, v]) => <DropdownMenuItem key={k} onClick={() => go(k)}>{v}</DropdownMenuItem>)}</DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" onClick={() => setDark(!dark)} aria-pressed={dark}>{dark ? <SunIcon data-icon="inline-start" /> : <MoonIcon data-icon="inline-start" />}{dark ? "浅色" : "深色"}</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-14 px-4 py-8">
        <div className="space-y-3">
          <Badge variant="outline">候选主题</Badge>
          <h1 className="text-4xl font-extrabold">{t.name}</h1>
          <p className="text-lg text-muted-foreground">{t.tagline}</p>
          <p className="max-w-3xl leading-relaxed">{t.why}</p>
        </div>

        <Section id="practice" title="答题">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[2fr_1fr]"><Practice /><ExamBar /></div>
        </Section>

        <Section id="colors" title="颜色">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">{COLORS.map(([k, v]) => <div key={k} className="space-y-1.5"><div className="h-14 rounded-lg border" style={{ background: `var(--${k})` }} /><div className="text-sm font-medium">{v}</div><code className="font-mono text-xs break-all text-muted-foreground">--{k}</code></div>)}</div>
        </Section>

        <Section id="type" title="文字、间距和层次">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card><CardContent className="space-y-3">
              <p className="font-heading text-4xl font-extrabold">一级标题 Heading 1</p><p className="font-heading text-2xl font-bold">二级标题 Heading 2</p><p className="font-heading text-xl font-semibold">三级标题 Heading 3</p><p className="font-heading text-base font-semibold">四级标题 Heading 4</p>
              <p className="text-base leading-relaxed">正文：检索增强生成（RAG）让模型依据外部资料回答。</p><p lang="ja" className="text-base leading-relaxed">本文：検索拡張生成（RAG）は、外部資料に基づいて回答します。</p>
              <p className="text-sm text-muted-foreground">小字：最近更新于 2026年12月27日</p><p><code className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-sm">bedrock:InvokeModel</code></p>
              <Button variant="link" className="px-0" onClick={() => go("type")}>查看完整解析</Button>
            </CardContent></Card>
            <Card><CardContent className="space-y-5">
              <div><p className="mb-2 text-sm font-medium">间距 1 / 2 / 4 / 6 / 8</p><div className="flex items-end gap-3">{["size-1", "size-2", "size-4", "size-6", "size-8"].map((c) => <div key={c} className={`${c} bg-primary`} />)}</div></div>
              <div><p className="mb-2 text-sm font-medium">圆角 sm / md / lg / xl</p><div className="flex gap-3">{["rounded-sm", "rounded-md", "rounded-lg", "rounded-xl"].map((c) => <div key={c} className={`${c} size-14 border-2 border-primary bg-accent`} />)}</div></div>
              <div><p className="mb-2 text-sm font-medium">层次 1 / 2 / 3</p><div className="flex gap-5 pb-3">{["shadow-sm", "shadow-md", "shadow-lg"].map((c) => <div key={c} className={`${c} size-16 rounded-lg border bg-card`} />)}</div></div>
            </CardContent></Card>
          </div>
        </Section>

        <Section id="buttons" title="按钮">
          <div className="flex flex-wrap items-center gap-3">
            <Button>开始练习</Button><Button variant="secondary">保存草稿</Button><Button variant="outline">预览</Button><Button variant="ghost">取消</Button><Button variant="destructive">删除题目</Button>
            <Tooltip><TooltipTrigger render={<Button variant="outline" size="icon" aria-label="标记这道题" />}><FlagIcon /></TooltipTrigger><TooltipContent>标记这道题</TooltipContent></Tooltip>
            <Button disabled>不可用</Button>
            <Button disabled={saving} onClick={() => { setSaving(true); setTimeout(() => setSaving(false), 1500); }}>{saving && <Spinner data-icon="inline-start" />}{saving ? "保存中…" : "点击看加载状态"}</Button>
          </div>
        </Section>

        <Section id="forms" title="表单">
          <Card><CardContent><FieldGroup className="grid gap-6 md:grid-cols-2">
            <Field><FieldLabel htmlFor="f1">题目编号</FieldLabel><Input id="f1" defaultValue="Q-0146" /><FieldDescription>保存后不能修改</FieldDescription></Field>
            <Field data-invalid><FieldLabel htmlFor="f2">邮箱</FieldLabel><Input id="f2" type="email" defaultValue="lin@example" aria-invalid aria-describedby="f2e" /><FieldError id="f2e">请输入完整的邮箱地址，例如 name@example.com</FieldError></Field>
            <Field><FieldLabel htmlFor="f3">考试领域</FieldLabel><Select items={DOMAIN_ITEMS} defaultValue="1"><SelectTrigger id="f3" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{DOMAIN_ITEMS.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent></Select></Field>
            <Field><FieldLabel htmlFor="f4">计划考试日期</FieldLabel><Popover><PopoverTrigger render={<Button id="f4" variant="outline" className="justify-start font-normal" />}><CalendarIcon data-icon="inline-start" />{date ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "long" }).format(date) : "选择日期"}</PopoverTrigger><PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" locale={zhCN} selected={date} onSelect={setDate} defaultMonth={date} /></PopoverContent></Popover></Field>
            <Field className="md:col-span-2"><FieldLabel htmlFor="f5">解析</FieldLabel><Textarea id="f5" defaultValue="Knowledge Bases 托管了切分、向量化和检索。" /></Field>
            <div className="space-y-3"><Field orientation="horizontal"><Checkbox id="c1" defaultChecked /><FieldLabel htmlFor="c1">只练习做错的题</FieldLabel></Field><Field orientation="horizontal"><Checkbox id="c2" /><FieldLabel htmlFor="c2">包含已标记的题</FieldLabel></Field></div>
            <div className="space-y-4"><RadioGroup defaultValue="s" aria-label="题型"><Field orientation="horizontal"><RadioGroupItem id="r1" value="s" /><FieldLabel htmlFor="r1">单选题</FieldLabel></Field><Field orientation="horizontal"><RadioGroupItem id="r2" value="m" /><FieldLabel htmlFor="r2">多选题</FieldLabel></Field></RadioGroup><Field orientation="horizontal"><Switch id="s1" defaultChecked /><FieldLabel htmlFor="s1">提交后立即显示解析</FieldLabel></Field></div>
          </FieldGroup></CardContent></Card>
        </Section>

        <Section id="data" title="数据">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_2fr]">
            <Card><CardHeader><CardTitle>模拟考试成绩</CardTitle><CardDescription>正确率 77%，估算已达到及格水平</CardDescription></CardHeader><CardContent className="space-y-4">{DOMAINS.map(([n, v]) => <Progress key={n} value={v}><ProgressLabel>{n}</ProgressLabel><ProgressValue /></Progress>)}</CardContent></Card>
            <div className="min-w-0 space-y-3">
              <Table><TableHeader><TableRow><TableHead>编号</TableHead><TableHead>题目</TableHead><TableHead>领域</TableHead><TableHead>语言</TableHead><TableHead>状态</TableHead></TableRow></TableHeader><TableBody>{ROWS.map((r) => <TableRow key={r[0]}><TableCell className="font-mono text-xs">{r[0]}</TableCell><TableCell className="font-medium">{r[1]}</TableCell><TableCell>{r[2]}</TableCell><TableCell>{r[3]}</TableCell><TableCell><StatusBadge s={r[4]} /></TableCell></TableRow>)}</TableBody></Table>
              <Pagination aria-label="分页"><PaginationContent><PaginationItem><PaginationPrevious text="上一页" aria-label="上一页" href="#data" onClick={(e) => { e.preventDefault(); setPage(Math.max(1, page - 1)); }} /></PaginationItem>{[1, 2, 3].map((n) => <PaginationItem key={n}><PaginationLink href="#data" aria-label={`第 ${n} 页`} isActive={n === page} onClick={(e) => { e.preventDefault(); setPage(n); }}>{n}</PaginationLink></PaginationItem>)}<PaginationItem><PaginationNext text="下一页" aria-label="下一页" href="#data" onClick={(e) => { e.preventDefault(); setPage(Math.min(3, page + 1)); }} /></PaginationItem></PaginationContent></Pagination>
            </div>
          </div>
        </Section>

        <Section id="nav" title="导航">
          <Breadcrumb aria-label="面包屑"><BreadcrumbList><BreadcrumbItem><BreadcrumbLink href="#nav" onClick={(e) => e.preventDefault()}>题库管理</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink href="#nav" onClick={(e) => e.preventDefault()}>AIP-C01</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Q-0142</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Tabs defaultValue="zh"><TabsList><TabsTrigger value="zh">中文</TabsTrigger><TabsTrigger value="ja">日本語</TabsTrigger><TabsTrigger value="en">English</TabsTrigger></TabsList>{([["zh", "zh-CN"], ["ja", "ja"], ["en", "en"]] as const).map(([v, l]) => <TabsContent key={v} value={v} lang={l} className="motion-step pt-2 leading-relaxed">{QUESTION[l].stem}</TabsContent>)}</Tabs>
            <div className="space-y-4">
              <DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" />}><LanguagesIcon data-icon="inline-start" />界面语言<ChevronDownIcon data-icon="inline-end" /></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem>中文</DropdownMenuItem><DropdownMenuItem>日本語</DropdownMenuItem><DropdownMenuItem>English</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem>跟随浏览器</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
              <Accordion defaultValue={["a"]}><AccordionItem value="a"><AccordionTrigger>多选题怎么计分？</AccordionTrigger><AccordionContent>必须选出全部正确选项才得分，没有部分得分。</AccordionContent></AccordionItem><AccordionItem value="b"><AccordionTrigger>猜错会倒扣分吗？</AccordionTrigger><AccordionContent>不会。没有作答的题目按答错处理。</AccordionContent></AccordionItem></Accordion>
            </div>
          </div>
        </Section>

        <Section id="feedback" title="反馈">
          <div className="grid gap-3 md:grid-cols-2">
            <Alert className="border-success text-success"><CircleCheckIcon /><AlertTitle>题目已发布</AlertTitle><AlertDescription>考生现在可以练习这道题。</AlertDescription></Alert>
            <Alert className="border-warning text-warning"><TriangleAlertIcon /><AlertTitle>剩余 10 分钟</AlertTitle><AlertDescription>到时会自动交卷。</AlertDescription></Alert>
            <Alert variant="destructive" className="border-destructive"><CircleXIcon /><AlertTitle>导入失败</AlertTitle><AlertDescription>第 12 行缺少日文选项，请补充后重试。</AlertDescription></Alert>
            <Alert className="border-info text-info"><InfoIcon /><AlertTitle>计划维护</AlertTitle><AlertDescription>12月30日 2:00～3:00 暂停服务。</AlertDescription></Alert>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => toast.success("草稿已保存")}>显示成功通知</Button>
            <Button variant="outline" onClick={() => toast.error("保存失败，请检查网络后重试")}>显示错误通知</Button>
            <Dialog><DialogTrigger render={<Button variant="outline" />}>打开对话框</DialogTrigger><DialogContent showCloseButton={false}><DialogHeader><DialogTitle>下架这道题？</DialogTitle><DialogDescription>考生将看不到它，已有的作答记录会保留。</DialogDescription></DialogHeader><DialogFooter><DialogClose render={<Button variant="outline" />}>取消</DialogClose><DialogClose render={<Button variant="destructive" />}>下架</DialogClose></DialogFooter></DialogContent></Dialog>
          </div>
          <div className="max-w-md space-y-3"><Progress value={progress}><ProgressLabel>今日目标</ProgressLabel><ProgressValue /></Progress><Button size="sm" variant="secondary" onClick={() => setProgress((v) => (v >= 100 ? 20 : v + 20))}>再完成 4 题</Button>{progress >= 100 && <Badge className="motion-pop ml-2 bg-highlight text-highlight-foreground"><TrophyIcon />今日目标达成</Badge>}</div>
        </Section>

        <Section id="states" title="状态">
          <div className="grid gap-4 md:grid-cols-3">
            <Card><CardHeader><CardTitle>加载中</CardTitle></CardHeader><CardContent className="space-y-3" aria-busy="true"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></CardContent></Card>
            <Card><CardContent><Empty><EmptyHeader><EmptyMedia variant="icon"><InboxIcon /></EmptyMedia><EmptyTitle>还没有练习记录</EmptyTitle><EmptyDescription>完成第一组题目后，成绩会显示在这里。</EmptyDescription></EmptyHeader><EmptyContent><Button size="sm">开始第一组练习</Button></EmptyContent></Empty></CardContent></Card>
            <Card><CardContent><Empty><EmptyHeader><EmptyMedia variant="icon" className="bg-destructive/10 text-destructive"><TriangleAlertIcon /></EmptyMedia><EmptyTitle>题目加载失败</EmptyTitle><EmptyDescription>你的作答已保存，请检查网络后重试。</EmptyDescription></EmptyHeader><EmptyContent><Button size="sm" variant="outline">重试</Button></EmptyContent></Empty></CardContent></Card>
          </div>
        </Section>

        <Section id="motion" title="动画">
          <Table><TableHeader><TableRow><TableHead>Token</TableHead><TableHead>值</TableHead><TableHead>用途</TableHead></TableRow></TableHeader><TableBody>
            {([["--motion-fast", t.motion[0], "悬停、聚焦、按下、开关，以及浮层关闭"], ["--motion-base", t.motion[1], "对话框、菜单、提示、展开，以及切换题目"], ["--motion-slow", t.motion[2], "进度变化、答对和达成目标"], ["--ease-enter", t.ease[0], "出现和变化"], ["--ease-leave", t.ease[1], "离开"]] as const).map((r) => <TableRow key={r[0]}><TableCell className="font-mono text-xs">{r[0]}</TableCell><TableCell>{r[1]}</TableCell><TableCell className="whitespace-normal">{r[2]}</TableCell></TableRow>)}
          </TableBody></Table>
          <p className="text-sm text-muted-foreground">系统设置了「减少动态效果」时，所有动画都会关闭。</p>
        </Section>
        <Separator />
        <p className="text-sm text-muted-foreground">示例题目为原创，仅用于预览。本产品与 AWS 无关，未获其认可。</p>
      </main>
      <Toaster theme={dark ? "dark" : "light"} position="bottom-right" />
    </TooltipProvider>
  );
}

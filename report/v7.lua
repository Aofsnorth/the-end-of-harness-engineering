-- Read only the independently verified summary located next to this report.
local lang = 'en'

local function number(value, divisor)
  if type(value) ~= 'number' then return 'NA' end
  local text = string.format('%.2f',value / (divisor or 1))
  if lang == 'id' then return (text:gsub('%.',',')) end
  return text
end

local labels = {
  en = {pi='Pi', retry4='Retry', formatRetry='Retry + format', teohe4='V4', teohe5='V5',
    local6='V6 local', teohe6='V6', v7Core='V7 core', v7Hybrid='V7 Hybrid', teohe7='V7 calibrated'},
  id = {pi='Pi', retry4='Retry', formatRetry='Retry + format', teohe4='V4', teohe5='V5',
    local6='V6 lokal', teohe6='V6', v7Core='V7 inti', v7Hybrid='V7 hibrida', teohe7='V7 terkalibrasi'}
}

local function arm_label(arm)
  return assert(labels[lang][arm])
end

local function outcomes(s)
 local lines
 local head
 if lang == 'en' then
   head = {'## Results for '..s.model,'',
     string.format('Run `%s` contains **%d unique evaluation tasks** with %d repetitions. Of %d evaluation trials there were %d errors. The model received %d calls during the session, including development and validation.',
       s.id,s.uniqueTasks,s.repeats,s.evaluation.n,s.evaluation.errors,s.messages.all.calls),'',
     '| Strategy | Passed | Errors | Calls | Seconds/solution evaluation | Seconds/solution full | Tokens/solution evaluation | Tokens/solution full |',
     '|---|---:|---:|---:|---:|---:|---:|---:|'}
 else
   head = {'## Hasil pada '..s.model,'',
     string.format('Run `%s` memuat **%d tugas evaluasi unik** dengan %d pengulangan. Dari %d percobaan evaluasi terdapat %d galat. Model menerima %d panggilan selama sesi, termasuk pengembangan dan validasi.',
       s.id,s.uniqueTasks,s.repeats,s.evaluation.n,s.evaluation.errors,s.messages.all.calls),'',
     '| Strategi | Lulus | Galat | Panggilan | Detik/solusi evaluasi | Detik/solusi penuh | Token/solusi evaluasi | Token/solusi penuh |',
     '|---|---:|---:|---:|---:|---:|---:|---:|'}
 end
 lines = head
 local bars={}
 for _,g in ipairs(s.groups) do
   local name=arm_label(g.arm)
   table.insert(lines,string.format('| %s | %d/%d | %d | %d | %s | %s | %s | %s |',name,g.passed,g.n,g.errors,g.calls,
    number(g.rawMsPerPass,1000),number(g.msPerPass,1000),number(g.rawTokensPerPass),number(g.tokensPerPass)))
   table.insert(bars,string.format('<div style="display:grid;grid-template-columns:9em 1fr 3em;gap:1em;align-items:center"><span>%s</span><div style="background:#e1e9ee"><div style="height:.8em;background:#127267;width:%.3f%%"></div></div><strong>%d/%d</strong></div>',
     name,100*g.passed/g.n,g.passed,g.n))
 end
 local p=s.comparison
 if lang == 'en' then
   local comparison=string.format('Calibrated V7 compared with V6 obtained %d wins, %d ties and %d losses.',p.wins,p.ties,p.losses)
   table.insert(lines,'')
   table.insert(lines,'<figure><div role="img" aria-label="'..comparison..' All values are in the previous table.">'..table.concat(bars)..'</div><figcaption>Pass rate for each strategy on model '..s.model..'.</figcaption></figure>')
   table.insert(lines,'')
   table.insert(lines,comparison..' Exact McNemar p value '..number(p.exact)..'. A small sample does not support general superiority claims.')
 else
   local comparison=string.format('V7 terkalibrasi dibandingkan V6 memperoleh %d kemenangan, %d seri dan %d kekalahan.',p.wins,p.ties,p.losses)
   table.insert(lines,'')
   table.insert(lines,'<figure><div role="img" aria-label="'..comparison..' Seluruh nilai ada di tabel sebelumnya.">'..table.concat(bars)..'</div><figcaption>Proporsi keberhasilan pada setiap strategi untuk model '..s.model..'.</figcaption></figure>')
   table.insert(lines,'')
   table.insert(lines,comparison..' Nilai p eksak McNemar '..number(p.exact)..'. Sampel kecil tidak mendukung klaim keunggulan umum.')
 end
 return table.concat(lines,'\n')
end

local function projection(label,point)
 local text
 if lang == 'en' then
   local statuses={
    never='no savings at a positive task count',
    equal='equal cost for every task count',
    cheaper='cheaper from the first task'}
   text=statuses[point.status]
   if point.status=='crossing' then
     text=string.format('cost is no higher starting at task %d and lower starting at task %d',point.even,point.cheaper)
   elseif point.status=='temporary' then
     text=string.format('the initial advantage disappears and cost is higher starting at task %d',point.dearer)
   end
   return string.format('- For %s, the fixed extra cost is %s and the saving per task is %s. Prediction: %s.',label,number(point.extra),number(point.savedPerTask),assert(text))
 end
 local statuses={
  never='tidak ada penghematan pada jumlah tugas positif',
  equal='biaya sama untuk setiap jumlah tugas',
  cheaper='lebih murah sejak tugas pertama'}
 text=statuses[point.status]
 if point.status=='crossing' then
   text=string.format('biaya tidak lebih tinggi mulai tugas ke-%d dan lebih rendah mulai tugas ke-%d',point.even,point.cheaper)
 elseif point.status=='temporary' then
   text=string.format('keunggulan awal hilang dan biaya lebih tinggi mulai tugas ke-%d',point.dearer)
 end
 return string.format('- Untuk %s, biaya tambahan tetap %s dan penghematan per tugas %s. Prediksi %s.',label,number(point.extra),number(point.savedPerTask),assert(text))
end

local function paired(s)
 -- An earlier audit may be in memory during a long-running pilot.
 if type(s.byTask)~='table' then return '' end
 local title={lang == 'en' and 'Task' or 'Tugas'}
 local counts={'---'}
 for _,g in ipairs(s.groups) do
   table.insert(title,arm_label(g.arm))
   table.insert(counts,'---:')
 end
 local lines
 if lang == 'en' then
   lines={'## Per-task results','',
    string.format('Each cell shows the number of passes out of %d repetitions. There are %d unique tasks.',s.repeats,s.uniqueTasks),'',
    '| '..table.concat(title,' | ')..' |','|'..table.concat(counts,'|')..'|'}
 else
   lines={'## Hasil per tugas','',
    string.format('Setiap sel menunjukkan jumlah lulus dari %d pengulangan. Ada %d tugas unik.',s.repeats,s.uniqueTasks),'',
    '| '..table.concat(title,' | ')..' |','|'..table.concat(counts,'|')..'|'}
 end
 for _,row in ipairs(s.byTask) do
   local cells={'`'..row.task..'`'}
   for _,g in ipairs(s.groups) do table.insert(cells,tostring(row.passed[g.arm])) end
   table.insert(lines,'| '..table.concat(cells,' | ')..' |')
 end
 table.insert(lines,'')
 if lang == 'en' then
   table.insert(lines,'## Break-even projection against V6')
   table.insert(lines,'')
   if type(s.breakEven)=='table' then
     table.insert(lines,'The projection assumes fixed average cost per task and one calibration for this profile. The figures below are extrapolations from a small sample.')
     table.insert(lines,'')
     table.insert(lines,projection('time (ms)',s.breakEven.ms))
     table.insert(lines,projection('tokens',s.breakEven.tokens))
   else
     table.insert(lines,'NA. The projection requires equal results on every pair, at least one solution and complete measurements without errors.')
   end
 else
   table.insert(lines,'## Proyeksi titik impas terhadap V6')
   table.insert(lines,'')
   if type(s.breakEven)=='table' then
     table.insert(lines,'Proyeksi mengasumsikan biaya rata-rata per tugas tetap dan kalibrasi cukup sekali untuk profil ini. Angka berikut adalah ekstrapolasi dari sampel kecil.')
     table.insert(lines,'')
     table.insert(lines,projection('waktu (ms)',s.breakEven.ms))
     table.insert(lines,projection('token',s.breakEven.tokens))
   else
     table.insert(lines,'NA. Proyeksi mensyaratkan hasil sama pada setiap pasangan, sedikitnya satu solusi dan pengukuran lengkap tanpa galat.')
   end
 end
 return table.concat(lines,'\n')
end

local function calibration(s)
 local d=s.decision
 local lines
 if lang == 'en' then
   local verdict=d.accepted and 'accepts the candidate' or 'keeps the parent'
   lines={'## Policy selection','',
    string.format('Initial limit %d local checks. The candidate proposes %d. Validation decides **%s** with reason `%s`. Applied limit %d.',d.parent.initialChecks,d.candidate.initialChecks,verdict,d.reason,d.selected.initialChecks),'',
    string.format('The parent passed %d/%d and the candidate passed %d/%d on validation. Development, validation and selection required %d calls, %s tokens and %s seconds, including %d errors. Base calibration required %s seconds.',d.before.passed,d.before.n,d.after.passed,d.after.n,s.setup.calls,number(s.setup.tokens),number(s.setup.ms,1000),s.setup.errors,number(s.baseSetupMs,1000)),'',
    '| Strategy | Median (ms) | P95 (ms) | Total evaluation (ms) | Extra preparation (ms) | Input tokens evaluation | Output tokens evaluation |',
    '|---|---:|---:|---:|---:|---:|---:|'}
 else
   local verdict=d.accepted and 'menerima kandidat' or 'mempertahankan induk'
   lines={'## Pemilihan kebijakan','',
    string.format('Batas awal %d pemeriksaan lokal. Kandidat mengusulkan %d. Validasi memutuskan **%s** dengan alasan `%s`. Batas yang diterapkan %d.',d.parent.initialChecks,d.candidate.initialChecks,verdict,d.reason,d.selected.initialChecks),'',
    string.format('Induk lulus %d/%d dan kandidat lulus %d/%d pada validasi. Pengembangan, validasi dan seleksi memerlukan %d panggilan, %s token dan %s detik, termasuk %d galat. Kalibrasi dasar memerlukan %s detik.',d.before.passed,d.before.n,d.after.passed,d.after.n,s.setup.calls,number(s.setup.tokens),number(s.setup.ms,1000),s.setup.errors,number(s.baseSetupMs,1000)),'',
    '| Strategi | Median (ms) | P95 (ms) | Total evaluasi (ms) | Tambahan persiapan (ms) | Token masuk evaluasi | Token keluar evaluasi |',
    '|---|---:|---:|---:|---:|---:|---:|'}
 end
 for _,g in ipairs(s.groups) do
   table.insert(lines,string.format('| %s | %s | %d | %d | %d | %s | %s |',arm_label(g.arm),number(g.medianMs),g.p95Ms,g.ms,g.setupMs,number(g.input),number(g.output)))
 end
 local v=s.versions
 local git=type(s.git.head)=='string' and s.git.head or (lang == 'en' and 'not available' or 'tidak tersedia')
 local tail
 if lang == 'en' then
   tail={'','## Measurement trail','',
     'Run `'..s.id..'`'..(s.config and ' from `'..s.config..'`' or '')..'.','',
     string.format('System messages are counted separately at %s tokens per call. This figure is already included in total input.',number(s.messages.systemTokens)),'',
     string.format('Python %s, Transformers %s, PyTorch %s, Pi %s and Node %s.',v.python,v.transformers,v.torch,v.pi,v.node),'',
     'Model revision `'..s.revision..'`. Git `'..git..'`. Local changes at start `'..tostring(s.git.dirty)..'`.','',
     'SHA-256 log `'..s.checksum..'`.'}
 else
   tail={'','## Jejak pengukuran','',
     'Run `'..s.id..'`'..(s.config and ' dari `'..s.config..'`' or '')..'.','',
     string.format('Pesan sistem dihitung terpisah sebanyak %s token per panggilan. Angka ini sudah termasuk dalam total masukan.',number(s.messages.systemTokens)),'',
     string.format('Python %s, Transformers %s, PyTorch %s, Pi %s dan Node %s.',v.python,v.transformers,v.torch,v.pi,v.node),'',
     'Revisi model `'..s.revision..'`. Git `'..git..'`. Perubahan lokal saat mulai `'..tostring(s.git.dirty)..'`.','',
     'SHA-256 log `'..s.checksum..'`.'}
 end
 for _,line in ipairs(tail) do table.insert(lines,line) end
 return table.concat(lines,'\n')
end

local function meta_lang(value)
 if value == nil then return 'en' end
 local text = pandoc.utils.stringify(value)
 if text == 'id' then return 'id' end
 return 'en'
end

function Pandoc(doc)
 lang = meta_lang(doc.meta.lang)
 return doc:walk({Div = function(block)
  if block.identifier ~= 'v7-results' then return nil end
  local f=assert(io.open('summary.json','r'))
  local s=pandoc.json.decode(f:read('*a'))
  f:close()
  assert(s.schema=='TEOHE-v7-audit-1')
  return pandoc.read(outcomes(s)..'\n\n'..paired(s)..'\n\n'..calibration(s),'markdown').blocks
 end})
end

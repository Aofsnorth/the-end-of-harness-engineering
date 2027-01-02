-- Recompute table cells and chart labels as part of each Quarto render.
local lang = "en"

local labels = {
  en = {
    pi = "Pi", retry4 = "Retry", formatRetry = "Retry + format", teohe4 = "V4", teohe5 = "V5",
    local6 = "V6 local", teohe6 = "V6"
  },
  id = {
    pi = "Pi", retry4 = "Retry", formatRetry = "Retry + format", teohe4 = "V4", teohe5 = "V5",
    local6 = "V6 lokal", teohe6 = "V6"
  }
}

local function json(name)
  local input = assert(io.open("../data/" .. name, "r"))
  local data = pandoc.json.decode(input:read("*a"))
  input:close()
  return data
end

local function number(value, divisor)
  if type(value) ~= "number" then return "NA" end
  local text = string.format("%.2f", value / (divisor or 1))
  if lang == "id" then return (text:gsub("%.", ",")) end
  return text
end

local function by_arm(items)
  local result = {}
  for _, row in ipairs(items) do result[row.arm] = row end
  return result
end

local function section(study, key)
  local groups = by_arm(study.groups)
  local v = groups.teohe6
  local baseline = groups.teohe4
  local comparison = by_arm(study.contrasts).teohe4
  local diagnostics = by_arm(study.integration.groups)
  local file = assert(io.open("../data/v6/" .. key .. ".jsonl", "r"))
  local h = pandoc.json.decode(file:read("*l"))
  file:close()
  assert(h.engine.model == study.model and study.checksum == json("v6/index.json").logs[key])
  local e = h.engine
  local title = "## " .. study.model
  local lines
  if lang == "en" then
    lines = {title, "", string.format(
      "V6 passed **%d/%d** and V4 passed **%d/%d**. There were %d wins, %d ties and %d losses for V6. Exact p value %s.",
      v.passed, v.n, baseline.passed, baseline.n, comparison.wins, comparison.ties,
      comparison.losses, number(comparison.exact)), "",
      "| Method | Passed | Calls | Seconds/solution | Tokens/solution | Both checks |",
      "|---|---:|---:|---:|---:|---:|"}
  else
    lines = {title, "", string.format(
      "V6 lulus **%d/%d** dan V4 lulus **%d/%d**. Ada %d kemenangan, %d seri dan %d kekalahan V6. Nilai p eksak %s.",
      v.passed, v.n, baseline.passed, baseline.n, comparison.wins, comparison.ties,
      comparison.losses, number(comparison.exact)), "",
      "| Metode | Lulus | Panggilan | Detik/solusi | Token/solusi | Kedua uji |",
      "|---|---:|---:|---:|---:|---:|"}
  end
  local bars = {}
  for _, g in ipairs(study.groups) do
    local label = assert(labels[lang][g.arm])
    table.insert(lines, string.format("| %s | %d/%d | %d | %s | %s | %d |",
      label, g.passed, g.n, g.calls, number(g.chargedMsPerPass, 1000),
      number(g.tokensPerPass), diagnostics[g.arm].both))
    table.insert(bars, string.format(
      '<span>%s</span><div class="track"><div class="bar %s" style="width:%.3f%%"></div></div><strong>%d/%d</strong>',
      label, g.arm, 100 * g.passed / g.n, g.passed, g.n))
  end
  local alt
  if lang == "en" then
    alt = string.format("%s. V6 solutions %d of %d, V4 %d. The previous table lists all methods.",
                        study.model, v.passed, v.n, baseline.passed)
    table.insert(lines, "")
    table.insert(lines, "The last column counts answers that pass the main assessment and the function diagnostics.")
    table.insert(lines, "")
    table.insert(lines, '<figure><div class="comparison" role="img" aria-label="' .. alt .. '">' ..
      table.concat(bars) .. '</div><figcaption>Solutions per method on ' .. study.model ..
      '. Bar length shows the proportion of passing tasks.</figcaption></figure>')
    table.insert(lines, "")
    table.insert(lines, string.format(
      "Calibration %d ms. The validation decision is %s. The measurement environment uses Python %s, PyTorch %s, Transformers %s, Pi %s and Node %s. Model revision \x60%s\x60.",
      study.setupMs, study.policy.accept and "accepts the proposal" or "returns to the parent",
      e.python, e.torch, e.transformers, h.pi.version, h.environment.node, study.revision))
  else
    alt = string.format("%s. Jumlah solusi V6 %d dari %d, V4 %d. Tabel sebelumnya memuat semua metode.",
                        study.model, v.passed, v.n, baseline.passed)
    table.insert(lines, "")
    table.insert(lines, "Kolom terakhir menghitung jawaban yang lulus penilaian utama dan diagnostik fungsi.")
    table.insert(lines, "")
    table.insert(lines, '<figure><div class="comparison" role="img" aria-label="' .. alt .. '">' ..
      table.concat(bars) .. '</div><figcaption>Solusi per metode pada ' .. study.model ..
      '. Panjang batang menunjukkan proporsi soal yang lulus.</figcaption></figure>')
    table.insert(lines, "")
    table.insert(lines, string.format(
      "Kalibrasi %d ms. Keputusan validasi adalah %s. Lingkungan pengukuran menggunakan Python %s, PyTorch %s, Transformers %s, Pi %s dan Node %s. Revisi model \x60%s\x60.",
      study.setupMs, study.policy.accept and "menerima usulan" or "kembali ke induk",
      e.python, e.torch, e.transformers, h.pi.version, h.environment.node, study.revision))
  end
  return table.concat(lines, "\n")
end

local function meta_lang(value)
  if value == nil then return "en" end
  local text = pandoc.utils.stringify(value)
  if text == "id" then return "id" end
  return "en"
end

function Pandoc(doc)
  lang = meta_lang(doc.meta.lang)
  return doc:walk({Div = function(block)
    if block.identifier ~= "v6-results" then return nil end
    local sections = {}
    for _, study in ipairs(json("derived/summary.json")) do
      local key = study.name:match("^v6%-(.+)$")
      if key then table.insert(sections, section(study, key)) end
    end
    assert(#sections == 2, "Missing audited studies")
    return pandoc.read(table.concat(sections, "\n\n"), "markdown").blocks
  end})
end

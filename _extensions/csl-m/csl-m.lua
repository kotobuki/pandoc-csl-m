-- CSL-Mのスタイルを citeproc-js で整形するフィルター。citeproc: false と一緒に使う
local dir = pandoc.path.directory(PANDOC_SCRIPT_FILE)
if quarto and quarto.utils then dir = pandoc.path.directory(quarto.utils.resolve_path('csl-m.lua')) end
local str = pandoc.utils.stringify

local function runtime()
  local deno = os.getenv('QUARTO_DENO')
  if deno and deno ~= '' then return deno, { 'run', '--quiet', '--no-lock', '--allow-read', '--allow-env' } end
  return os.getenv('CSLM_NODE') or 'node', {}
end
local function list(v)
  if v == nil then return {} end
  if pandoc.utils.type(v) == 'List' then return v:map(str) end
  return { str(v) }
end
local function inlines(html)
  return pandoc.utils.blocks_to_inlines(pandoc.read(html, 'html').blocks, { pandoc.Space() })
end

-- 注番号の前のスペースを除き、欧文の句読点（, . など）の後ろに注番号を移す。和文の「。」「、」は注番号の後のまま
local function place_notes(after)
  return function(xs)
    local i = 1
    while i <= #xs do
      local x = xs[i]
      local last = x.t == 'Span' and x.classes:includes('citation') and x.content[#x.content]
      if last and last.t == 'Note' then
        if #x.content == 1 and i > 1 and xs[i - 1].t == 'Space' then xs:remove(i - 1); i = i - 1 end
        local nxt = xs[i + 1]
        if after and nxt and nxt.t == 'Str' then
          local mark, rest = nxt.text:match('^([.,;:!?]+)(.*)$')
          if mark then
            if #x.content > 1 then x.content:insert(#x.content, pandoc.Str(mark)) else xs:insert(i, pandoc.Str(mark)); i = i + 1 end
            xs[i] = x
            if rest == '' then xs:remove(i + 1) else xs[i + 1] = pandoc.Str(rest) end
          end
        end
      end
      i = i + 1
    end
    return xs
  end
end

function Pandoc(doc)
  local own = doc.meta['csl-m'] or {}
  local style = own.csl or doc.meta.csl
  style = style and str(style)
  if not style or style == '' then return end
  local input = { style = style, files = pandoc.List(), bibItems = pandoc.List(), clusters = pandoc.List(), nocite = pandoc.List() }
  local files = list(own.bibliography or doc.meta.bibliography)
  if #files == 0 or files[1] == '' then error('[csl-m] 文献データがありません。csl-m: の bibliography に指定してください') end
  for _, f in ipairs(files) do
    if f:match('%.json$') then input.files:insert(f) else
      if not f:match('%.bib$') and not f:match('%.bibtex$') then error('[csl-m] 対応していない形式です（.json か .bib を指定してください）: ' .. f) end
      local text
      if pandoc.system.read_file then text = pandoc.system.read_file(f) -- Windowsで日本語を含むパスも読める
      else local h = assert(io.open(f, 'r')); text = h:read('a'); h:close() end
      local bib = pandoc.read(text, f:match('%.bibtex$') and 'bibtex' or 'biblatex')
      input.bibItems:extend(pandoc.json.decode(pandoc.write(bib, 'csljson'), false))
    end
  end
  if doc.meta.nocite then
    pandoc.Div(pandoc.utils.type(doc.meta.nocite) == 'Blocks' and doc.meta.nocite or pandoc.Plain(doc.meta.nocite)):walk { Cite = function(c)
      for _, x in ipairs(c.citations) do input.nocite:insert(x.id) end
    end }
  end
  -- 文書順に引用を集める
  local collect = { traverse = 'topdown', Cite = function(c)
    input.clusters:insert(pandoc.List(c.citations):map(function(x)
      return { id = x.id, prefix = str(x.prefix), suffix = str(x.suffix), mode = x.mode }
    end))
    return nil, false
  end }
  doc.blocks:walk(collect)
  if #input.clusters == 0 and #input.nocite == 0 then return end
  local cmd, args = runtime()
  args[#args + 1] = pandoc.path.join { dir, 'engine.mjs' }
  local ok, raw = pcall(pandoc.pipe, cmd, args, pandoc.json.encode(input))
  if not ok then error('[csl-m] 引用エンジンを実行できませんでした（' .. cmd .. '）。Pandoc単体で使うときはNode.jsが必要です。\n' .. tostring(raw)) end
  local out = pandoc.json.decode(raw, false)
  for _, w in ipairs(out.warnings) do io.stderr:write('[csl-m] ' .. w .. '\n') end
  for _, id in ipairs(out.missing) do 
    local hint = id:match('^%l+%-') and ({ tbl = 1, fig = 1, sec = 1, eq = 1, lst = 1 })[id:match('^%l+')] and '（Quartoの図表などの参照なら、Pandoc単体では変換されません）' or ''
    io.stderr:write('[csl-m] 文献データにないキー: ' .. id .. hint .. '\n')
  end

  local n = 0
  local function replace(in_note)
    local f = { traverse = 'topdown' }
    f.Note = function(el)
      return pandoc.Note(el.content:walk(replace(true))), false
    end
    f.Cite = function(c)
      n = n + 1
      local text = out.texts[n]
      if type(text) ~= 'string' then return nil, false end
      local res = inlines(text)
      if out.note and not in_note then res = pandoc.Inlines { pandoc.Note { pandoc.Para(res) } } end
      if type(out.authors[n]) == 'string' then res = pandoc.Inlines(out.authors[n]) .. res end
      return pandoc.Span(res, { class = 'citation' }), false
    end
    return f
  end
  doc.blocks = doc.blocks:walk(replace(false))
  if out.note then doc.blocks = doc.blocks:walk { Inlines = place_notes(doc.meta['notes-after-punctuation'] ~= false) } end
  local refs = pandoc.Blocks {}
  for _, e in ipairs(out.entries) do
    refs:insert(pandoc.Div({ pandoc.Para(inlines(e.html)) }, { id = 'ref-' .. e.id, class = 'csl-entry' }))
  end
  local attr = pandoc.Attr('refs', { 'references', 'csl-bib-body', 'hanging-indent' })
  local placed = false
  doc.blocks = doc.blocks:walk { Div = function(d)
    if d.identifier == 'refs' then placed = true; return pandoc.Div(refs, attr) end
  end }
  if not placed then doc.blocks:insert(pandoc.Div(refs, attr)) end
  return doc
end

(() => {
  'use strict';

  const STORAGE_KEY = 'researchmind_gemini_api_key';
  const MODEL = 'gemini-2.5-flash';
  const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

  const state = {
    apiKey: '',
    running: false,
    abortController: null,
    timerId: null,
    startTime: 0,
    topic: '',
    searchRaw: '',
    readerRaw: '',
    reportMd: '',
    criticMd: '',
    sources: []
  };

  const dom = {
    engineModePill: document.getElementById('engineModePill'),
    openSettingsBtn: document.getElementById('openSettingsBtn'),
    keyDot: document.getElementById('keyDot'),
    keyStatusLabel: document.getElementById('keyStatusLabel'),
    settingsModal: document.getElementById('settingsModal'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    cancelSettingsBtn: document.getElementById('cancelSettingsBtn'),
    apiKeyForm: document.getElementById('apiKeyForm'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    toggleKeyBtn: document.getElementById('toggleKeyBtn'),
    clearKeyBtn: document.getElementById('clearKeyBtn'),
    keyErrorMsg: document.getElementById('keyErrorMsg'),

    researchForm: document.getElementById('researchForm'),
    topicInput: document.getElementById('topicInput'),
    runPipelineBtn: document.getElementById('runPipelineBtn'),
    runBtnLabel: document.getElementById('runBtnLabel'),
    stopPipelineBtn: document.getElementById('stopPipelineBtn'),
    exampleChips: document.querySelectorAll('.example-chip'),
    elapsedTimer: document.getElementById('elapsedTimer'),

    alertBanner: document.getElementById('alertBanner'),
    alertTitle: document.getElementById('alertTitle'),
    alertMessage: document.getElementById('alertMessage'),
    dismissAlertBtn: document.getElementById('dismissAlertBtn'),

    resultsSection: document.getElementById('resultsSection'),
    rawSearchOutput: document.getElementById('rawSearchOutput'),
    rawReaderOutput: document.getElementById('rawReaderOutput'),
    sourcesPanel: document.getElementById('sourcesPanel'),
    sourcesList: document.getElementById('sourcesList'),
    reportPanel: document.getElementById('reportPanel'),
    reportMarkdownBody: document.getElementById('reportMarkdownBody'),
    criticPanel: document.getElementById('criticPanel'),
    criticScoreBadge: document.getElementById('criticScoreBadge'),
    criticMarkdownBody: document.getElementById('criticMarkdownBody'),
    copyReportBtn: document.getElementById('copyReportBtn'),
    copyBtnLabel: document.getElementById('copyBtnLabel'),
    downloadMdBtn: document.getElementById('downloadMdBtn'),
    newSearchBtn: document.getElementById('newSearchBtn')
  };

  function init() {
    loadKey();
    if (typeof window.marked !== 'undefined' && typeof window.marked.setOptions === 'function') {
      window.marked.setOptions({ gfm: true, breaks: true });
    }
    bindEvents();
  }

  function bindEvents() {
    dom.openSettingsBtn.addEventListener('click', openModal);
    dom.closeSettingsBtn.addEventListener('click', closeModal);
    dom.cancelSettingsBtn.addEventListener('click', closeModal);
    dom.settingsModal.addEventListener('click', (e) => {
      if (e.target === dom.settingsModal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.settingsModal.classList.contains('hidden')) closeModal();
    });
    dom.toggleKeyBtn.addEventListener('click', () => {
      const hidden = dom.apiKeyInput.type === 'password';
      dom.apiKeyInput.type = hidden ? 'text' : 'password';
      dom.toggleKeyBtn.textContent = hidden ? 'Hide' : 'Show';
    });
    dom.apiKeyForm.addEventListener('submit', (e) => {
      e.preventDefault();
      saveKey();
    });
    dom.clearKeyBtn.addEventListener('click', clearKey);

    dom.researchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      runPipeline();
    });
    dom.stopPipelineBtn.addEventListener('click', () => {
      if (state.abortController) state.abortController.abort();
    });
    dom.exampleChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        if (state.running) return;
        dom.topicInput.value = chip.dataset.topic || chip.textContent.trim();
        dom.topicInput.focus();
      });
    });
    dom.dismissAlertBtn.addEventListener('click', hideAlert);

    dom.copyReportBtn.addEventListener('click', copyReport);
    dom.downloadMdBtn.addEventListener('click', downloadReport);
    dom.newSearchBtn.addEventListener('click', resetSearch);
  }

  // =========================================================================
  // API Key Storage (Optional — works without any key)
  // =========================================================================
  function loadKey() {
    try {
      state.apiKey = (localStorage.getItem(STORAGE_KEY) || '').trim();
    } catch {
      state.apiKey = '';
    }
    renderKeyStatus();
  }

  function renderKeyStatus() {
    dom.keyDot.classList.remove('is-missing');
    dom.keyDot.classList.add('is-ready');

    if (state.apiKey) {
      dom.keyStatusLabel.textContent = `Gemini Key (${state.apiKey.slice(0, 4)}…${state.apiKey.slice(-4)})`;
      if (dom.engineModePill) {
        dom.engineModePill.innerHTML = '<code>gemini-2.5-flash</code>';
      }
    } else {
      dom.keyStatusLabel.textContent = 'No Key Needed (Optional AI Key)';
      if (dom.engineModePill) {
        dom.engineModePill.innerHTML = '<code>Keyless Live Mode</code>';
      }
    }
  }

  function openModal() {
    dom.apiKeyInput.value = state.apiKey;
    dom.apiKeyInput.type = 'password';
    dom.toggleKeyBtn.textContent = 'Show';
    dom.keyErrorMsg.classList.add('hidden');
    dom.settingsModal.classList.remove('hidden');
    setTimeout(() => dom.apiKeyInput.focus(), 40);
  }

  function closeModal() {
    dom.settingsModal.classList.add('hidden');
  }

  function saveKey() {
    const val = dom.apiKeyInput.value.trim();
    if (!val) {
      clearKey();
      return;
    }
    if (val.length < 20) {
      dom.keyErrorMsg.textContent = 'Please enter a valid Gemini API key, or click Clear to use Keyless Mode.';
      dom.keyErrorMsg.classList.remove('hidden');
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, val);
      state.apiKey = val;
      renderKeyStatus();
      closeModal();
      hideAlert();
    } catch (err) {
      dom.keyErrorMsg.textContent = `Storage error: ${err.message}`;
      dom.keyErrorMsg.classList.remove('hidden');
    }
  }

  function clearKey() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    state.apiKey = '';
    dom.apiKeyInput.value = '';
    renderKeyStatus();
    closeModal();
  }

  // =========================================================================
  // Alerts & Stepper UI
  // =========================================================================
  function showAlert(title, message, warning = false) {
    dom.alertTitle.textContent = title;
    dom.alertMessage.textContent = message;
    dom.alertBanner.classList.remove('hidden', 'is-warning');
    if (warning) dom.alertBanner.classList.add('is-warning');
  }

  function hideAlert() {
    dom.alertBanner.classList.add('hidden');
  }

  function setStep(stepNum, status, label) {
    const card = document.querySelector(`.step-card[data-step="${stepNum}"]`);
    const badge = document.querySelector(`[data-status="${stepNum}"]`);
    if (card) {
      card.classList.remove('active', 'done', 'error');
      if (status === 'running') card.classList.add('active');
      if (status === 'done') card.classList.add('done');
      if (status === 'error') card.classList.add('error');
    }
    if (badge) {
      badge.classList.remove('status-waiting', 'status-running', 'status-done', 'status-error');
      if (status === 'waiting') {
        badge.classList.add('status-waiting');
        badge.textContent = label || 'WAITING';
      } else if (status === 'running') {
        badge.classList.add('status-running');
        badge.textContent = label || '● RUNNING';
      } else if (status === 'done') {
        badge.classList.add('status-done');
        badge.textContent = label || '✓ DONE';
      } else if (status === 'error') {
        badge.classList.add('status-error');
        badge.textContent = label || '! ERROR';
      }
    }
  }

  function resetSteps() {
    for (let i = 1; i <= 4; i++) setStep(i, 'waiting', 'WAITING');
    dom.elapsedTimer.textContent = '0.0s';
  }

  function startTimer() {
    stopTimer();
    state.startTime = performance.now();
    state.timerId = setInterval(() => {
      dom.elapsedTimer.textContent = `${((performance.now() - state.startTime) / 1000).toFixed(1)}s`;
    }, 100);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  // =========================================================================
  // Keyless Live Web Research Helpers (Wikipedia + OpenAlex + Hacker News)
  // =========================================================================
  function stripHtml(htmlText) {
    const div = document.createElement('div');
    div.innerHTML = htmlText || '';
    return (div.textContent || div.innerText || '').replace(/\s+/g, ' ').trim();
  }

  function reconstructOpenAlexAbstract(invertedIndex) {
    if (!invertedIndex || typeof invertedIndex !== 'object') return '';
    const words = [];
    for (const [word, positions] of Object.entries(invertedIndex)) {
      if (!Array.isArray(positions)) continue;
      for (const pos of positions) {
        words[pos] = word;
      }
    }
    return words.filter(Boolean).join(' ').trim();
  }

  function makeSource(uri, title, category) {
    let domain = category || 'web';
    try {
      domain = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    return { uri, title: title || domain, domain, category };
  }

  async function runKeylessSearch(topic, signal) {
    const encoded = encodeURIComponent(topic);
    const [wikiRes, openAlexRes, hnRes] = await Promise.allSettled([
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&srlimit=4&format=json&origin=*`,
        { signal }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://api.openalex.org/works?search=${encoded}&per-page=4&sort=relevance_score:desc`,
        { signal }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://hn.algolia.com/api/v1/search?query=${encoded}&tags=story&hitsPerPage=4`,
        { signal }
      ).then((r) => (r.ok ? r.json() : null))
    ]);

    const wikiHits = [];
    const paperHits = [];
    const hnHits = [];
    const sources = [];
    const seenUrls = new Set();

    const addSource = (uri, title, category) => {
      if (!uri || !uri.startsWith('http') || seenUrls.has(uri)) return;
      seenUrls.add(uri);
      sources.push(makeSource(uri, title, category));
    };

    if (wikiRes.status === 'fulfilled' && Array.isArray(wikiRes.value?.query?.search)) {
      for (const item of wikiRes.value.query.search) {
        const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
        const snippet = stripHtml(item.snippet);
        wikiHits.push({ title: item.title, url: pageUrl, snippet });
        addSource(pageUrl, `${item.title} — Wikipedia`, 'Reference');
      }
    }

    if (openAlexRes.status === 'fulfilled' && Array.isArray(openAlexRes.value?.results)) {
      for (const work of openAlexRes.value.results) {
        const url = work.primary_location?.landing_page_url || work.doi || work.id;
        const abstract = reconstructOpenAlexAbstract(work.abstract_inverted_index);
        paperHits.push({
          title: work.title || 'Untitled Research Work',
          year: work.publication_year || 'n.d.',
          citations: work.cited_by_count ?? 0,
          url,
          abstract
        });
        addSource(url, work.title || 'Academic Paper', 'Research');
      }
    }

    if (hnRes.status === 'fulfilled' && Array.isArray(hnRes.value?.hits)) {
      for (const hit of hnRes.value.hits) {
        const url = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
        hnHits.push({
          title: hit.title || 'Community Discussion',
          points: hit.points ?? 0,
          comments: hit.num_comments ?? 0,
          url,
          hnUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`
        });
        addSource(url, hit.title || 'Community Article', 'Community');
      }
    }

    const rawLines = [`LIVE KEYLESS SEARCH RESULTS FOR: "${topic}"`, ''];

    rawLines.push(`=== Wikipedia Knowledge Hits (${wikiHits.length}) ===`);
    if (wikiHits.length) {
      wikiHits.forEach((w, i) => {
        rawLines.push(`${i + 1}. ${w.title}\n   URL: ${w.url}\n   Snippet: ${w.snippet}`);
      });
    } else {
      rawLines.push('No Wikipedia matches returned.');
    }

    rawLines.push('', `=== OpenAlex Academic Research (${paperHits.length}) ===`);
    if (paperHits.length) {
      paperHits.forEach((p, i) => {
        rawLines.push(
          `${i + 1}. ${p.title} (${p.year}, ${p.citations} citations)\n   URL: ${p.url}\n   Abstract: ${(p.abstract || 'No abstract available.').slice(0, 260)}`
        );
      });
    } else {
      rawLines.push('No OpenAlex papers returned.');
    }

    rawLines.push('', `=== Hacker News / Tech Discussions (${hnHits.length}) ===`);
    if (hnHits.length) {
      hnHits.forEach((h, i) => {
        rawLines.push(
          `${i + 1}. ${h.title} (${h.points} pts, ${h.comments} comments)\n   URL: ${h.url}`
        );
      });
    } else {
      rawLines.push('No Hacker News discussions returned.');
    }

    return {
      text: rawLines.join('\n'),
      sources,
      data: { wikiHits, paperHits, hnHits }
    };
  }

  async function runKeylessReader(topic, searchData, signal) {
    const topWiki = searchData.wikiHits.slice(0, 2);
    const wikiSummaries = [];

    const fetched = await Promise.allSettled(
      topWiki.map((w) =>
        fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w.title.replace(/ /g, '_'))}`,
          { signal }
        ).then((r) => (r.ok ? r.json() : null))
      )
    );

    fetched.forEach((res, idx) => {
      if (res.status === 'fulfilled' && res.value?.extract) {
        wikiSummaries.push({
          title: res.value.title || topWiki[idx].title,
          description: res.value.description || '',
          extract: res.value.extract,
          url: res.value.content_urls?.desktop?.page || topWiki[idx].url
        });
      }
    });

    const paperDetails = searchData.paperHits.filter((p) => p.abstract).slice(0, 3);
    const totalCitations = searchData.paperHits.reduce((sum, p) => sum + (p.citations || 0), 0);
    const totalPoints = searchData.hnHits.reduce((sum, h) => sum + (h.points || 0), 0);

    const readerLines = [
      `DEEP CONTENT EXTRACTION FOR: "${topic}"`,
      `Aggregated Signals: ${wikiSummaries.length} full encyclopedia briefs, ${paperDetails.length} research abstracts (${totalCitations} combined citations), ${searchData.hnHits.length} community threads (${totalPoints} total points).`,
      ''
    ];

    if (wikiSummaries.length) {
      readerLines.push('--- Encyclopedia Deep Extracts ---');
      wikiSummaries.forEach((s) => {
        readerLines.push(`# ${s.title}${s.description ? ` (${s.description})` : ''}\nURL: ${s.url}\n${s.extract}\n`);
      });
    }

    if (paperDetails.length) {
      readerLines.push('--- Peer-Reviewed Research Abstracts ---');
      paperDetails.forEach((p) => {
        readerLines.push(`# ${p.title} (${p.year}, ${p.citations} citations)\nURL: ${p.url}\n${p.abstract.slice(0, 650)}\n`);
      });
    }

    return {
      text: readerLines.join('\n'),
      parsed: { wikiSummaries, paperDetails, totalCitations, totalPoints }
    };
  }

  function runKeylessWriter(topic, searchData, readerParsed, sources) {
    const { wikiSummaries, paperDetails, totalCitations, totalPoints } = readerParsed;
    const leadSummary =
      wikiSummaries[0]?.extract ||
      paperDetails[0]?.abstract ||
      `Live multi-source retrieval for "${topic}" gathered ${sources.length} real-world references across encyclopedia records, academic literature, and practitioner discussions.`;

    const keyFindings = [];

    if (wikiSummaries.length > 0) {
      const primary = wikiSummaries[0];
      keyFindings.push(
        `### 1. Foundational Context — ${primary.title}\n${primary.extract} ([Source](${primary.url}))`
      );
    } else if (searchData.wikiHits.length > 0) {
      const w = searchData.wikiHits[0];
      keyFindings.push(`### 1. Core Landscape — ${w.title}\n${w.snippet}... ([Source](${w.url}))`);
    }

    if (paperDetails.length > 0) {
      const topPaper = paperDetails[0];
      const snippet = topPaper.abstract.split(/(?<=[.!?])\s+/).slice(0, 3).join(' ');
      keyFindings.push(
        `### 2. Academic & Research Momentum (${totalCitations.toLocaleString()} Citations Tracked)\nRecent literature such as *${topPaper.title}* (${topPaper.year}, ${topPaper.citations} citations) highlights key developments: ${snippet} ([Paper](${topPaper.url}))`
      );
    } else {
      keyFindings.push(
        `### 2. Research Signal Coverage\nAcross the retrieved sources for **${topic}**, formal peer-reviewed abstracts were sparse on OpenAlex, indicating either an emerging practitioner-led niche or terminology variation worth exploring with narrower technical keywords.`
      );
    }

    if (searchData.hnHits.length > 0) {
      const topThreads = searchData.hnHits
        .slice(0, 3)
        .map((h) => `- [${h.title}](${h.url}) (${h.points} points, ${h.comments} comments)`)
        .join('\n');
      keyFindings.push(
        `### 3. Practitioner & Community Signals (${totalPoints.toLocaleString()} Engagement Points)\nActive developer and market discussions around **${topic}** center on:\n${topThreads}`
      );
    } else {
      keyFindings.push(
        `### 3. Market & Adoption Takeaways\nCombining encyclopedia definitions with live reference sources reveals clear opportunities to build clearer tooling, benchmarks, and practical workflows around **${topic}**.`
      );
    }

    if (wikiSummaries[1]) {
      const second = wikiSummaries[1];
      keyFindings.push(
        `### 4. Adjacent Domain Connection — ${second.title}\n${second.extract.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')} ([Source](${second.url}))`
      );
    }

    const sourcesSection =
      sources.length > 0
        ? sources.map((s) => `- [${s.title}](${s.uri})`).join('\n')
        : '- No external URLs were returned for this query.';

    return [
      `## Introduction`,
      leadSummary,
      '',
      `> *Generated in **Keyless Live Mode** using real-time Wikipedia, OpenAlex Research, and Hacker News data (no API key required).*`,
      '',
      `## Key Findings`,
      keyFindings.join('\n\n'),
      '',
      `## Conclusion`,
      `Based on ${sources.length} live sources retrieved across reference knowledge, academic literature (${totalCitations.toLocaleString()} citations), and practitioner threads (${totalPoints.toLocaleString()} points), **${topic}** shows tangible activity across both foundational concepts and applied implementations. Adding an optional Gemini API key in Settings unlocks full generative LLM synthesis on top of these live sources.`,
      '',
      `## Sources`,
      sourcesSection
    ].join('\n');
  }

  function runKeylessCritic(topic, reportMd, sources, readerParsed) {
    const sourceCount = sources.length;
    const hasResearch = readerParsed.paperDetails.length > 0;
    const hasCommunity = readerParsed.totalPoints > 0;
    const hasWiki = readerParsed.wikiSummaries.length > 0;

    let score = 6.2;
    if (sourceCount >= 6) score += 1.0;
    else if (sourceCount >= 3) score += 0.5;
    if (hasWiki) score += 0.6;
    if (hasResearch) score += 0.7;
    if (hasCommunity) score += 0.5;
    score = Math.min(9.2, Math.round(score * 10) / 10);

    const strengths = [
      `Grounded directly in ${sourceCount} live, clickable sources retrieved in real time without needing any paid API key.`,
      hasResearch
        ? `Incorporates peer-reviewed literature (${readerParsed.totalCitations.toLocaleString()} citations) alongside practitioner signal.`
        : `Covers clear foundational context and structured Markdown formatting for "${topic}".`
    ];

    const improvements = [
      'Keyless mode relies on extractive summaries from Wikipedia, OpenAlex, and Hacker News rather than deep generative reasoning.',
      sourceCount < 5
        ? 'Try a slightly broader or more specific keyword phrasing to surface additional primary sources.'
        : 'Add an optional Gemini API key in Settings for custom cross-source synthesis and tailored strategic insights.'
    ];

    return [
      `Score: ${score}/10`,
      '',
      'Strengths:',
      `- ${strengths[0]}`,
      `- ${strengths[1]}`,
      '',
      'Areas to Improve:',
      `- ${improvements[0]}`,
      `- ${improvements[1]}`,
      '',
      'One line verdict:',
      `Solid live-grounded baseline report (${sourceCount} verified sources) with zero API keys required.`
    ].join('\n');
  }

  // =========================================================================
  // Gemini API Wrapper (used when user optionally provides an API key)
  // =========================================================================
  async function callGemini({ systemInstruction, prompt, tools = null, temperature = 0.2, signal }) {
    const payload = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature }
    };
    if (systemInstruction) {
      payload.systemInstruction = { parts: [{ text: systemInstruction }] };
    }
    if (tools && tools.length > 0) {
      payload.tools = tools;
    }

    const res = await fetch(`${ENDPOINT}?key=${encodeURIComponent(state.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.error?.message || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.isToolUnsupported =
        Boolean(tools) &&
        (msg.toLowerCase().includes('tool') ||
          msg.toLowerCase().includes('google_search') ||
          msg.toLowerCase().includes('url_context') ||
          msg.toLowerCase().includes('grounding'));
      throw err;
    }

    const candidate = data?.candidates?.[0];
    const text = (candidate?.content?.parts || []).map((p) => p.text || '').join('').trim();
    if (!text) {
      throw new Error(`Empty response from Gemini (${candidate?.finishReason || 'unknown'}).`);
    }

    const sources = extractSources(candidate?.groundingMetadata);
    return { text, sources };
  }

  function extractSources(metadata) {
    const chunks = metadata?.groundingChunks;
    if (!Array.isArray(chunks)) return [];
    const seen = new Set();
    const out = [];
    for (const c of chunks) {
      const uri = c?.web?.uri;
      if (!uri || !uri.startsWith('http') || seen.has(uri)) continue;
      seen.add(uri);
      let domain = 'web';
      try {
        domain = new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        // ignore
      }
      out.push({ uri, title: (c?.web?.title || domain).trim(), domain });
    }
    return out;
  }

  // =========================================================================
  // Sequential 4-Agent Pipeline (Keyless Live Mode OR Optional Gemini Mode)
  // =========================================================================
  async function runPipeline() {
    if (state.running) return;
    const topic = dom.topicInput.value.trim();
    if (!topic) {
      showAlert('Topic Required', 'Please enter a research topic first.', true);
      dom.topicInput.focus();
      return;
    }

    hideAlert();
    resetSteps();
    state.topic = topic;
    state.searchRaw = '';
    state.readerRaw = '';
    state.reportMd = '';
    state.criticMd = '';
    state.sources = [];
    state.running = true;
    state.abortController = new AbortController();
    const { signal } = state.abortController;

    dom.runPipelineBtn.disabled = true;
    dom.runBtnLabel.textContent = 'Running Pipeline...';
    dom.stopPipelineBtn.classList.remove('hidden');
    dom.resultsSection.classList.remove('hidden');
    dom.sourcesPanel.classList.add('hidden');
    dom.reportPanel.classList.add('hidden');
    dom.criticPanel.classList.add('hidden');
    dom.rawSearchOutput.textContent = 'Searching...';
    dom.rawReaderOutput.textContent = 'Waiting for Search Agent...';
    startTimer();

    try {
      if (!state.apiKey) {
        // -------------------------------------------------------------------
        // KEYLESS LIVE MODE (Zero API Key Required)
        // -------------------------------------------------------------------
        setStep(1, 'running');
        const searchRes = await runKeylessSearch(topic, signal);
        state.searchRaw = searchRes.text;
        state.sources = searchRes.sources;
        dom.rawSearchOutput.textContent = searchRes.text;
        setStep(1, 'done', searchRes.sources.length ? `✓ ${searchRes.sources.length} SOURCES` : '✓ DONE');

        setStep(2, 'running');
        dom.rawReaderOutput.textContent = 'Reading top live sources...';
        const readerRes = await runKeylessReader(topic, searchRes.data, signal);
        state.readerRaw = readerRes.text;
        dom.rawReaderOutput.textContent = readerRes.text;
        setStep(2, 'done');

        setStep(3, 'running');
        await new Promise((r) => setTimeout(r, 220));
        state.reportMd = runKeylessWriter(topic, searchRes.data, readerRes.parsed, state.sources);
        renderSources();
        dom.reportMarkdownBody.innerHTML = renderMarkdown(state.reportMd);
        dom.reportPanel.classList.remove('hidden');
        setStep(3, 'done');

        setStep(4, 'running');
        await new Promise((r) => setTimeout(r, 180));
        state.criticMd = runKeylessCritic(topic, state.reportMd, state.sources, readerRes.parsed);
        const scoreMatch = state.criticMd.match(/Score:\s*([0-9]+(?:\.[0-9]+)?\s*\/\s*10)/i);
        dom.criticScoreBadge.textContent = scoreMatch ? scoreMatch[1].replace(/\s+/g, '') : 'Reviewed';
        dom.criticMarkdownBody.innerHTML = renderMarkdown(state.criticMd);
        dom.criticPanel.classList.remove('hidden');
        setStep(4, 'done');
      } else {
        // -------------------------------------------------------------------
        // GEMINI AI MODE (Optional API Key Provided)
        // -------------------------------------------------------------------
        setStep(1, 'running');
        let searchRes;
        const searchPrompt = `Find recent, reliable and detailed information about: ${topic}. Include key facts, statistics, and relevant source titles/URLs.`;
        try {
          searchRes = await callGemini({
            systemInstruction:
              'You are Step 01 Search Agent. Use Google Search to gather recent, reliable information, titles, URLs, and key snippets.',
            prompt: searchPrompt,
            tools: [{ google_search: {} }],
            temperature: 0.2,
            signal
          });
        } catch (err) {
          if (err.isToolUnsupported) {
            showAlert('Google Search Fallback', 'Search grounding was unavailable on this key; using model knowledge synthesis.', true);
            searchRes = await callGemini({
              systemInstruction: 'You are Step 01 Search Agent. Gather reliable information, recent context, and key facts on the topic.',
              prompt: searchPrompt,
              temperature: 0.3,
              signal
            });
          } else {
            throw err;
          }
        }

        state.searchRaw = searchRes.text;
        state.sources = searchRes.sources;
        dom.rawSearchOutput.textContent = searchRes.text;
        setStep(1, 'done', searchRes.sources.length ? `✓ ${searchRes.sources.length} SOURCES` : '✓ DONE');

        setStep(2, 'running');
        dom.rawReaderOutput.textContent = 'Reading top sources...';
        const topUrls = state.sources.slice(0, 3).map((s) => s.uri);
        const readerPrompt = [
          `Based on the following search results about '${topic}', inspect the most relevant URL(s) and extract deeper content, data points, and technical/market details.`,
          topUrls.length ? `Top URLs:\n${topUrls.join('\n')}` : '',
          `Search Results:\n${state.searchRaw.slice(0, 2000)}`
        ]
          .filter(Boolean)
          .join('\n\n');

        let readerRes;
        try {
          readerRes = await callGemini({
            systemInstruction:
              'You are Step 02 Reader Agent. Read and extract deep, factual, nuanced details from the top URLs and search findings.',
            prompt: readerPrompt,
            tools: topUrls.length ? [{ url_context: {} }] : null,
            temperature: 0.2,
            signal
          });
        } catch (err) {
          if (err.isToolUnsupported) {
            readerRes = await callGemini({
              systemInstruction: 'You are Step 02 Reader Agent. Synthesize deeper technical, factual, and contextual insights from the search findings.',
              prompt: readerPrompt,
              temperature: 0.3,
              signal
            });
          } else {
            throw err;
          }
        }

        state.readerRaw = readerRes.text;
        dom.rawReaderOutput.textContent = readerRes.text;
        setStep(2, 'done');

        setStep(3, 'running');
        const researchCombined = `SEARCH RESULTS:\n${state.searchRaw}\n\nDETAILED SCRAPED CONTENT:\n${state.readerRaw}`;
        const writerRes = await callGemini({
          systemInstruction: 'You are an expert research writer. Write clear, structured and insightful reports.',
          prompt: [
            'Write a detailed research report on the topic below.',
            `Topic: ${topic}`,
            `Research Gathered:\n${researchCombined}`,
            topUrls.length ? `Verified URLs:\n${state.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}` : '',
            'Structure the report as:',
            '## Introduction',
            '## Key Findings (minimum 3 well-explained points)',
            '## Conclusion',
            '## Sources (list all URLs found in the research)',
            'Be detailed, factual and professional. Output clean Markdown only.'
          ]
            .filter(Boolean)
            .join('\n\n'),
          temperature: 0.4,
          signal
        });

        state.reportMd = writerRes.text;
        renderSources();
        dom.reportMarkdownBody.innerHTML = renderMarkdown(state.reportMd);
        dom.reportPanel.classList.remove('hidden');
        setStep(3, 'done');

        setStep(4, 'running');
        const criticRes = await callGemini({
          systemInstruction: 'You are a sharp and constructive research critic. Be honest and specific.',
          prompt: [
            'Review the research report below and evaluate it strictly.',
            `Report:\n${state.reportMd}`,
            'Respond in this exact format:',
            'Score: X/10',
            '',
            'Strengths:',
            '- ...',
            '- ...',
            '',
            'Areas to Improve:',
            '- ...',
            '- ...',
            '',
            'One line verdict:',
            '...'
          ].join('\n'),
          temperature: 0.2,
          signal
        });

        state.criticMd = criticRes.text;
        const scoreMatch = state.criticMd.match(/Score:\s*([0-9]+(?:\.[0-9]+)?\s*\/\s*10)/i);
        dom.criticScoreBadge.textContent = scoreMatch ? scoreMatch[1].replace(/\s+/g, '') : 'Reviewed';
        dom.criticMarkdownBody.innerHTML = renderMarkdown(state.criticMd);
        dom.criticPanel.classList.remove('hidden');
        setStep(4, 'done');
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        showAlert('Pipeline Stopped', 'Execution was cancelled.', true);
      } else {
        showAlert('Pipeline Error', err.message || 'Request failed.');
      }
      for (let i = 1; i <= 4; i++) {
        const card = document.querySelector(`.step-card[data-step="${i}"]`);
        if (card?.classList.contains('active')) setStep(i, 'error', '! FAILED');
      }
    } finally {
      stopTimer();
      state.running = false;
      state.abortController = null;
      dom.runPipelineBtn.disabled = false;
      dom.runBtnLabel.textContent = '⚡ Run Research Pipeline';
      dom.stopPipelineBtn.classList.add('hidden');
    }
  }

  function renderSources() {
    dom.sourcesList.innerHTML = '';
    if (!state.sources.length) {
      dom.sourcesPanel.classList.add('hidden');
      return;
    }
    state.sources.forEach((s) => {
      const a = document.createElement('a');
      a.className = 'source-pill';
      a.href = s.uri;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const d = document.createElement('span');
      d.textContent = s.domain;
      const t = document.createElement('span');
      t.textContent = s.title;
      a.appendChild(d);
      a.appendChild(t);
      dom.sourcesList.appendChild(a);
    });
    dom.sourcesPanel.classList.remove('hidden');
  }

  function renderMarkdown(md) {
    if (typeof window.marked !== 'undefined') {
      const html =
        typeof window.marked.parse === 'function' ? window.marked.parse(md) : window.marked(md);
      if (typeof window.DOMPurify !== 'undefined') {
        return window.DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
      }
      return html;
    }
    const pre = document.createElement('pre');
    pre.textContent = md;
    return pre.outerHTML;
  }

  async function copyReport() {
    if (!state.reportMd) return;
    try {
      await navigator.clipboard.writeText(`${state.reportMd}\n\n---\n\n${state.criticMd}`);
      dom.copyBtnLabel.textContent = 'Copied!';
      setTimeout(() => {
        dom.copyBtnLabel.textContent = 'Copy Report';
      }, 1800);
    } catch {
      showAlert('Clipboard Blocked', 'Use Download Report (.md) instead.', true);
    }
  }

  function downloadReport() {
    if (!state.reportMd) return;
    const content = `# ResearchMind Report: ${state.topic}\n\n${state.reportMd}\n\n---\n\n## Critic Feedback\n\n${state.criticMd}\n`;
    const slug = (state.topic || 'research-report')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `research_report_${slug || 'output'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function resetSearch() {
    hideAlert();
    resetSteps();
    dom.resultsSection.classList.add('hidden');
    dom.topicInput.value = '';
    dom.topicInput.focus();
  }

  init();
})();

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { deleteFile, downloadFile, getFiles, login, register, uploadFile } from './api';
import type { FileFilter, FileItem } from './types';
import { fileKind, formatBytes, formatDate } from './utils.js';

const TOKEN_KEY = 'cloudshelf.token';
const EMAIL_KEY = 'cloudshelf.email';

function FileGlyph({ file }: { file: FileItem }) {
  const kind = fileKind(file);
  const symbol = kind === 'image' ? '▧' : kind === 'document' ? '▤' : '◇';
  return <div className={`file-glyph ${kind}`} aria-hidden="true">{symbol}</div>;
}

function AuthScreen({ onAuthenticated }: { onAuthenticated: (token: string, email: string) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = mode === 'login'
        ? await login(email.trim(), password)
        : await register(email.trim(), password);
      onAuthenticated(result.token, result.email);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Не удалось выполнить запрос.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand auth-brand">
          <span className="brand-mark">☁</span>
          <span>CloudShelf</span>
        </div>
        <div className="auth-heading">
          <p className="eyebrow">ТВОЁ ПРОСТРАНСТВО</p>
          <h1>{mode === 'login' ? 'С возвращением' : 'Создать аккаунт'}</h1>
          <p>Храни важные файлы в одном месте.</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Электронная почта</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            maxLength={256}
            required
          />
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder="Минимум 8 символов"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            maxLength={128}
            required
          />
          {error && <div className="inline-error" role="alert">{error}</div>}
          <button className="button primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Подождите…' : mode === 'login' ? 'Войти в хранилище' : 'Зарегистрироваться'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? 'Ещё нет аккаунта?' : 'Уже есть аккаунт?'}{' '}
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'login' ? 'Создать аккаунт' : 'Войти'}
          </button>
        </p>
        <p className="auth-footnote">Файлы доступны только после входа в аккаунт.</p>
      </section>
    </main>
  );
}

function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [email, setEmail] = useState(() => localStorage.getItem(EMAIL_KEY) ?? '');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [filter, setFilter] = useState<FileFilter>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const [pageError, setPageError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
    setToken(null);
    setEmail('');
    setFiles([]);
  }

  function acceptSession(nextToken: string, nextEmail: string) {
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(EMAIL_KEY, nextEmail);
    setToken(nextToken);
    setEmail(nextEmail);
    setNotice('Вы успешно вошли.');
  }

  async function refreshFiles(activeToken: string) {
    const result = await getFiles(activeToken);
    setFiles(result);
  }

  useEffect(() => {
    if (!token) {
      setFiles([]);
      return;
    }

    let isCurrent = true;
    setLoading(true);
    setPageError('');
    getFiles(token)
      .then((result) => { if (isCurrent) setFiles(result); })
      .catch((requestError: unknown) => {
        if (!isCurrent) return;
        const message = requestError instanceof Error ? requestError.message : 'Не удалось загрузить список файлов.';
        setPageError(message);
        if (message.includes('(401)')) clearSession();
      })
      .finally(() => { if (isCurrent) setLoading(false); });

    return () => { isCurrent = false; };
    // clearSession is intentionally not a dependency: the request is tied to the current token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const filteredFiles = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('ru-RU');
    return files.filter((file) => {
      const matchesSearch = !normalizedSearch || file.fileName.toLocaleLowerCase('ru-RU').includes(normalizedSearch);
      const kind = fileKind(file);
      const matchesFilter = filter === 'all' ||
        (filter === 'images' && kind === 'image') ||
        (filter === 'documents' && kind === 'document') ||
        (filter === 'other' && kind === 'other');
      return matchesSearch && matchesFilter;
    });
  }, [files, filter, search]);

  const totalSize = files.reduce((total, file) => total + file.size, 0);
  const imageCount = files.filter((file) => fileKind(file) === 'image').length;
  const documentCount = files.filter((file) => fileKind(file) === 'document').length;

  async function handleFilesPicked(fileList: FileList | File[]) {
    if (!token || fileList.length === 0) return;
    const selected = Array.from(fileList);
    setUploading(true);
    setNotice('');
    setPageError('');
    let uploadedCount = 0;

    for (const file of selected) {
      try {
        await uploadFile(token, file);
        uploadedCount += 1;
      } catch (requestError) {
        const message = requestError instanceof Error ? requestError.message : `Не удалось загрузить ${file.name}.`;
        setPageError(`${file.name}: ${message}`);
      }
    }

    try {
      await refreshFiles(token);
      if (uploadedCount > 0) setNotice(`Загружено файлов: ${uploadedCount}.`);
    } catch (requestError) {
      setPageError(requestError instanceof Error ? requestError.message : 'Не удалось обновить список файлов.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) void handleFilesPicked(event.target.files);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files) void handleFilesPicked(event.dataTransfer.files);
  }

  async function handleDownload(file: FileItem) {
    if (!token) return;
    setPageError('');
    try {
      await downloadFile(token, file);
    } catch (requestError) {
      setPageError(requestError instanceof Error ? requestError.message : 'Не удалось скачать файл.');
    }
  }

  async function handleDelete(file: FileItem) {
    if (!token || !window.confirm(`Удалить «${file.fileName}»? Это действие нельзя отменить.`)) return;
    setPageError('');
    try {
      await deleteFile(token, file.id);
      setFiles((current) => current.filter((item) => item.id !== file.id));
      setNotice('Файл удалён.');
    } catch (requestError) {
      setPageError(requestError instanceof Error ? requestError.message : 'Не удалось удалить файл.');
    }
  }

  if (!token) return <AuthScreen onAuthenticated={acceptSession} />;

  const menuItems: { key: FileFilter; label: string; count: number; symbol: string }[] = [
    { key: 'all', label: 'Все файлы', count: files.length, symbol: '▦' },
    { key: 'images', label: 'Изображения', count: imageCount, symbol: '▧' },
    { key: 'documents', label: 'Документы', count: documentCount, symbol: '▤' },
    { key: 'other', label: 'Остальное', count: files.length - imageCount - documentCount, symbol: '◇' },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">☁</span>
          <span>CloudShelf</span>
        </div>

        <div className="sidebar-label">БИБЛИОТЕКА</div>
        <nav className="side-nav" aria-label="Фильтры файлов">
          {menuItems.map((item) => (
            <button
              type="button"
              key={item.key}
              className={`nav-item ${filter === item.key ? 'active' : ''}`}
              onClick={() => setFilter(item.key)}
            >
              <span className="nav-symbol">{item.symbol}</span>
              <span>{item.label}</span>
              <span className="nav-count">{item.count}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="storage-note">
            <div className="storage-note-icon">☁</div>
            <div>
              <strong>CloudShelf</strong>
              <span>Личное хранилище</span>
            </div>
          </div>
          <button className="profile-row" type="button" onClick={clearSession} title="Выйти из аккаунта">
            <span className="avatar">{email.slice(0, 1).toUpperCase() || 'U'}</span>
            <span className="profile-email">{email}</span>
            <span className="logout-mark">↗</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">ТВОИ ФАЙЛЫ</p>
            <h1>Моё хранилище</h1>
          </div>
          <div className="topbar-actions">
            <div className="search-box">
              <span aria-hidden="true">⌕</span>
              <input
                aria-label="Поиск файлов"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Найти файл…"
              />
              
            </div>
            <button className="button primary upload-top-button" type="button" onClick={() => inputRef.current?.click()} disabled={uploading}>
              <span>＋</span> Загрузить
            </button>
          </div>
        </header>

        <section className="stats-grid" aria-label="Статистика хранилища">
          <article className="stat-card">
            <div className="stat-topline"><span>Всего файлов</span><span className="stat-icon blue">▦</span></div>
            <strong>{files.length}</strong>
            <small>В твоём хранилище</small>
          </article>
          <article className="stat-card">
            <div className="stat-topline"><span>Занято места</span><span className="stat-icon violet">◫</span></div>
            <strong>{formatBytes(totalSize)}</strong>
            <small>Суммарный размер файлов</small>
          </article>
          <article className="stat-card">
            <div className="stat-topline"><span>Изображения</span><span className="stat-icon amber">▧</span></div>
            <strong>{imageCount}</strong>
            <small>Фото и картинки</small>
          </article>
        </section>

        <section
          className={`upload-zone ${dragging ? 'dragging' : ''} ${uploading ? 'uploading' : ''}`}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={(event) => { const target = event.relatedTarget; if (!(target instanceof Node) || !event.currentTarget.contains(target)) setDragging(false); }}
          onDrop={onDrop}
        >
          <input ref={inputRef} className="visually-hidden" type="file" multiple onChange={onInputChange} />
          <div className="upload-cloud">↑</div>
          <div className="upload-copy">
            <strong>{uploading ? 'Загружаем файлы…' : 'Перетащи файлы сюда'}</strong>
            <span>или <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading}>выбери на устройстве</button></span>
          </div>
          <div className="upload-limit">До 50 МБ на файл</div>
        </section>

        {notice && <div className="notice" role="status"><span>✓</span>{notice}<button type="button" onClick={() => setNotice('')} aria-label="Закрыть уведомление">×</button></div>}
        {pageError && <div className="error-banner" role="alert">{pageError}<button type="button" onClick={() => setPageError('')} aria-label="Закрыть сообщение">×</button></div>}

        <section className="files-section">
          <div className="section-heading">
            <div>
              <h2>{filter === 'all' ? 'Недавние файлы' : menuItems.find((item) => item.key === filter)?.label}</h2>
              <p>{filteredFiles.length} {filteredFiles.length === 1 ? 'файл' : filteredFiles.length >= 2 && filteredFiles.length <= 4 ? 'файла' : 'файлов'}</p>
            </div>
            <button className="sort-button" type="button" onClick={() => setFiles((current) => [...current].sort((a, b) => b.uploadedAtUtc.localeCompare(a.uploadedAtUtc)))}>
              Сначала новые <span>⌄</span>
            </button>
          </div>

          <div className="file-list">
            <div className="file-list-header">
              <span>НАЗВАНИЕ</span><span>РАЗМЕР</span><span>ДАТА ДОБАВЛЕНИЯ</span><span aria-label="Действия" />
            </div>

            {loading ? (
              <div className="empty-state"><div className="spinner" /><strong>Загружаем файлы</strong><span>Секунду, почти готово.</span></div>
            ) : filteredFiles.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">▱</div>
                <strong>{search || filter !== 'all' ? 'Ничего не найдено' : 'Пока здесь пусто'}</strong>
                <span>{search || filter !== 'all' ? 'Попробуй изменить поиск или фильтр.' : 'Загрузи первый файл — он появится в этом списке.'}</span>
                {!search && filter === 'all' && <button className="button secondary" type="button" onClick={() => inputRef.current?.click()}>Выбрать файл</button>}
              </div>
            ) : filteredFiles.map((file) => (
              <article className="file-row" key={file.id}>
                <div className="file-name-cell">
                  <FileGlyph file={file} />
                  <div className="file-title-wrap">
                    <strong title={file.fileName}>{file.fileName}</strong>
                    <span>{file.contentType || 'Неизвестный тип'}</span>
                  </div>
                </div>
                <span className="file-size">{formatBytes(file.size)}</span>
                <span className="file-date">{formatDate(file.uploadedAtUtc)}</span>
                <div className="file-actions">
                  <button type="button" onClick={() => void handleDownload(file)} title="Скачать файл" aria-label={`Скачать ${file.fileName}`}>↓</button>
                  <button type="button" onClick={() => void handleDelete(file)} title="Удалить файл" aria-label={`Удалить ${file.fileName}`} className="delete-action">×</button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <footer className="page-footer">
          <span>CloudShelf <span className="footer-dot">·</span> Личные файлы в одном месте</span>
          <span className="connection-state"><i /> Хранилище активно</span>
        </footer>
      </main>
    </div>
  );
}

export default App;

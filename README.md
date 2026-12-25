# CloudShelf

**CloudShelf** — веб-приложение для хранения и управления пользовательскими файлами в облаке.

Проект разработан в рамках учебной практики «Разработка модулей программного обеспечения для компьютерных систем».

## Возможности приложения

- Регистрация и авторизация пользователей.
- Защита запросов с помощью JWT.
- Загрузка файлов размером до 50 МБ.
- Просмотр списка загруженных файлов.
- Поиск файлов по названию.
- Фильтрация файлов по типу.
- Скачивание и удаление файлов.
- Разделение файлов между пользователями.
- Сохранение информации о файлах после перезапуска приложения.

## Используемые технологии

| Компонент | Технологии |
|---|---|
| Backend | C#, ASP.NET Core Web API, .NET 10 |
| Frontend | React 19, TypeScript |
| Сборка frontend | Vite |
| База данных | SQLite, Entity Framework Core |
| Облачное хранилище | Yandex Object Storage |
| Работа с облаком | AWS SDK for .NET |
| Авторизация | JWT |
| Тестирование | xUnit |

## Архитектура проекта

Приложение состоит из трёх основных частей:

1. **Frontend** — пользовательский интерфейс на React.
2. **Backend** — серверная часть на ASP.NET Core, которая обрабатывает запросы и проверяет права доступа.
3. **Хранение данных** — SQLite используется для учётных записей и информации о файлах, Yandex Object Storage — для содержимого файлов.

## Структура проекта

```text
CloudShelf/
├── backend/
│   ├── CloudShelf.Api/
│   │   ├── Controllers/
│   │   ├── Data/
│   │   ├── DTOs/
│   │   ├── Models/
│   │   ├── Options/
│   │   ├── Services/
│   │   └── Program.cs
│   └── CloudShelf.Api.Tests/
├── frontend/
│   └── src/
├── CloudShelf.sln
├── .gitignore
└── README.md
```

## Установка и запуск

Для запуска проекта необходимы:

- .NET SDK 10.0;
- Node.js;
- npm;
- Git.

### 1. Клонирование репозитория

```bash
git clone https://github.com/splitofyou/CloudShelf.git
cd CloudShelf
```

### 2. Запуск серверной части

Открой первый терминал и выполни:

```powershell
cd backend/CloudShelf.Api
dotnet restore
dotnet run
```

Backend будет доступен по адресу:

`http://localhost:5000`

Проверить работу API можно по адресу:

`http://localhost:5000/health`

### 3. Запуск клиентской части

Открой второй терминал:

```powershell
cd frontend
npm install
npm run dev
```

Frontend будет доступен по адресу:

`http://localhost:5173`

После запуска можно зарегистрировать пользователя и начать работу с файлами.

## Подключение Yandex Object Storage

В проекте предусмотрена работа с Yandex Object Storage через S3 API.

Для подключения необходимо:

1. Создать бакет в Yandex Cloud.
2. Создать сервисный аккаунт.
3. Получить ключи доступа.
4. Назначить необходимые права на работу с объектами.
5. Указать параметры подключения в настройках backend.

Пример настройки через .NET User Secrets:

```powershell
dotnet user-secrets init --project .\\backend\\CloudShelf.Api\\CloudShelf.Api.csproj

dotnet user-secrets set "Storage:Provider" "Yandex" --project .\\backend\\CloudShelf.Api\\CloudShelf.Api.csproj
dotnet user-secrets set "Storage:BucketName" "ИМЯ_БАКЕТА" --project .\\backend\\CloudShelf.Api\\CloudShelf.Api.csproj
dotnet user-secrets set "Storage:AccessKey" "ACCESS_KEY" --project .\\backend\\CloudShelf.Api\\CloudShelf.Api.csproj
dotnet user-secrets set "Storage:SecretKey" "SECRET_KEY" --project .\\backend\\CloudShelf.Api\\CloudShelf.Api.csproj
dotnet user-secrets set "Storage:Endpoint" "https://s3.yandexcloud.net" --project .\\backend\\CloudShelf.Api\\CloudShelf.Api.csproj
dotnet user-secrets set "Storage:Region" "ru-central1" --project .\\backend\\CloudShelf.Api\\CloudShelf.Api.csproj
```

Секретные ключи нельзя размещать в открытом исходном коде или передавать в клиентскую часть приложения.

## Основные API-операции

| Метод | Адрес | Назначение |
|---|---|---|
| POST | `/api/auth/register` | Регистрация |
| POST | `/api/auth/login` | Авторизация |
| GET | `/api/files` | Получение списка файлов |
| POST | `/api/files` | Загрузка файла |
| GET | `/api/files/{id}/download` | Скачивание файла |
| DELETE | `/api/files/{id}` | Удаление файла |
| GET | `/health` | Проверка состояния сервера |

## Тестирование

Для запуска автоматических тестов backend из корневой папки проекта выполни:

```powershell
dotnet test CloudShelf.sln
```

Для проверки frontend:

```powershell
cd frontend
npm test
npm run build
```

Основные сценарии проверки:

- регистрация и вход пользователей;
- загрузка и получение файлов;
- скачивание и удаление;
- проверка доступа к файлам разных пользователей;
- обработка ошибок;
- сохранение данных после перезапуска.

## Результат проекта

В ходе разработки создано веб-приложение с клиентской и серверной частями, базой данных и подключением облачного файлового хранилища.

Проект проверен вручную: выполнены регистрация двух пользователей, загрузка, скачивание, удаление файлов и проверка разделения пользовательских данных.

**GitHub:** https://github.com/splitofyou/CloudShelf

**Текущий режим работы:** локальный запуск на компьютере разработчика.

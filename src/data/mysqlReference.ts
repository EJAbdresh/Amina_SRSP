import type {
  ActivityEvent,
  CliUtility,
  DatabaseSizeInfo,
  MysqlRole,
  MysqlUser,
  OverviewMetrics,
  SystemVariable,
} from '../types/mysql';

export const REFERENCE_OVERVIEW_METRICS: OverviewMetrics = {
  version: '8.0.39-MySQL',
  versionComment: 'MySQL Community Server - GPL',
  uptimeSeconds: 1248640,
  threadsConnected: 18,
  threadsRunning: 3,
  maxConnections: 151,
  questions: 482910,
  queries: 519340,
  bufferPoolSizeBytes: 134217728,
  bufferPagesData: 5420,
  bufferPagesTotal: 8192,
  userCount: 7,
  databaseCount: 6,
  charset: 'utf8mb4',
};

export const REFERENCE_DATABASES: DatabaseSizeInfo[] = [
  { name: 'university_erp', sizeMb: 142.8, tableCount: 28 },
  { name: 'student_portal', sizeMb: 86.4, tableCount: 19 },
  { name: 'library_catalog', sizeMb: 54.2, tableCount: 12 },
  { name: 'analytics_warehouse', sizeMb: 214.6, tableCount: 15 },
  { name: 'mysql', sizeMb: 11.4, tableCount: 37 },
  { name: 'information_schema', sizeMb: 0.2, tableCount: 79 },
];

export const REFERENCE_TABLES_BY_DB: Record<string, string[]> = {
  university_erp: ['students', 'courses', 'enrollments', 'grades', 'departments', 'faculty'],
  student_portal: ['accounts', 'sessions', 'notifications', 'schedule', 'assignments'],
  library_catalog: ['books', 'authors', 'loans', 'reservations'],
  analytics_warehouse: ['daily_metrics', 'query_audit', 'access_logs'],
  mysql: ['user', 'db', 'tables_priv', 'role_edges'],
  information_schema: ['TABLES', 'COLUMNS', 'USER_PRIVILEGES'],
};

export const REFERENCE_LOAD_SERIES = [
  { time: '09:00', qps: 142, cpu: 24, connections: 12 },
  { time: '10:00', qps: 218, cpu: 36, connections: 19 },
  { time: '11:00', qps: 284, cpu: 44, connections: 24 },
  { time: '12:00', qps: 196, cpu: 31, connections: 16 },
  { time: '13:00', qps: 245, cpu: 39, connections: 21 },
  { time: '14:00', qps: 332, cpu: 52, connections: 29 },
  { time: '15:00', qps: 298, cpu: 47, connections: 25 },
  { time: '16:00', qps: 264, cpu: 41, connections: 22 },
  { time: '17:00', qps: 188, cpu: 29, connections: 18 },
];

export const REFERENCE_USERS: MysqlUser[] = [
  {
    username: 'root',
    host: 'localhost',
    plugin: 'caching_sha2_password',
    status: 'active',
    passwordExpired: false,
    passwordExpiryPolicy: 'never',
    roles: ['db_admin'],
    limits: {
      maxQueriesPerHour: 0,
      maxUpdatesPerHour: 0,
      maxConnectionsPerHour: 0,
      maxUserConnections: 0,
    },
  },
  {
    username: 'dba_aidos',
    host: '%',
    plugin: 'caching_sha2_password',
    status: 'active',
    passwordExpired: false,
    passwordExpiryPolicy: '90days',
    roles: ['db_admin', 'backup_operator'],
    limits: {
      maxQueriesPerHour: 50000,
      maxUpdatesPerHour: 10000,
      maxConnectionsPerHour: 500,
      maxUserConnections: 25,
    },
  },
  {
    username: 'app_portal',
    host: '10.0.1.%',
    plugin: 'caching_sha2_password',
    status: 'active',
    passwordExpired: false,
    passwordExpiryPolicy: 'default',
    roles: ['app_readwrite'],
    limits: {
      maxQueriesPerHour: 120000,
      maxUpdatesPerHour: 30000,
      maxConnectionsPerHour: 1000,
      maxUserConnections: 40,
    },
  },
  {
    username: 'analyst_madina',
    host: '%',
    plugin: 'caching_sha2_password',
    status: 'active',
    passwordExpired: false,
    passwordExpiryPolicy: '90days',
    roles: ['analytics_reader'],
    limits: {
      maxQueriesPerHour: 15000,
      maxUpdatesPerHour: 0,
      maxConnectionsPerHour: 120,
      maxUserConnections: 5,
    },
  },
  {
    username: 'report_service',
    host: '192.168.10.%',
    plugin: 'mysql_native_password',
    status: 'active',
    passwordExpired: false,
    passwordExpiryPolicy: 'never',
    roles: ['analytics_reader'],
    limits: {
      maxQueriesPerHour: 25000,
      maxUpdatesPerHour: 500,
      maxConnectionsPerHour: 200,
      maxUserConnections: 10,
    },
  },
  {
    username: 'legacy_sync',
    host: 'localhost',
    plugin: 'mysql_native_password',
    status: 'locked',
    passwordExpired: true,
    passwordExpiryPolicy: 'immediate',
    roles: [],
    limits: {
      maxQueriesPerHour: 1000,
      maxUpdatesPerHour: 200,
      maxConnectionsPerHour: 30,
      maxUserConnections: 2,
    },
  },
  {
    username: 'backup_agent',
    host: 'localhost',
    plugin: 'sha256_password',
    status: 'active',
    passwordExpired: false,
    passwordExpiryPolicy: '90days',
    roles: ['backup_operator'],
    limits: {
      maxQueriesPerHour: 80000,
      maxUpdatesPerHour: 0,
      maxConnectionsPerHour: 60,
      maxUserConnections: 4,
    },
  },
];

export const REFERENCE_ROLES: MysqlRole[] = [
  {
    name: 'db_admin',
    host: '%',
    description: 'Барлық дерекқорларды, кестелерді және пайдаланушы құқықтарын толық әкімшілендіру рөлі.',
    privileges: ['ALL PRIVILEGES ON *.*', 'WITH GRANT OPTION'],
    members: ['root@localhost', 'dba_aidos@%'],
  },
  {
    name: 'app_readwrite',
    host: '%',
    description: 'Қолданба сервистеріне арналған негізгі оқу және жазу операциялары (DML).',
    privileges: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'EXECUTE'],
    members: ['app_portal@10.0.1.%'],
  },
  {
    name: 'analytics_reader',
    host: '%',
    description: 'Есептер мен аналитикалық сұраныстар үшін тек оқу (Read-Only) құқығы.',
    privileges: ['SELECT', 'SHOW VIEW'],
    members: ['analyst_madina@%', 'report_service@192.168.10.%'],
  },
  {
    name: 'backup_operator',
    host: 'localhost',
    description: 'Резервтік көшіру (mysqldump) және кестелерді оқшаулау операцияларына арналған рөл.',
    privileges: ['SELECT', 'LOCK TABLES', 'SHOW VIEW', 'EVENT', 'TRIGGER'],
    members: ['dba_aidos@%', 'backup_agent@localhost'],
  },
];

export const REFERENCE_GRANTS_BY_USER: Record<string, string[]> = {
  'root@localhost': [
    "GRANT ALL PRIVILEGES ON *.* TO 'root'@'localhost' WITH GRANT OPTION",
  ],
  'dba_aidos@%': [
    "GRANT USAGE ON *.* TO 'dba_aidos'@'%'",
    "GRANT `db_admin`@`%`, `backup_operator`@`localhost` TO 'dba_aidos'@'%'",
  ],
  'app_portal@10.0.1.%': [
    "GRANT USAGE ON *.* TO 'app_portal'@'10.0.1.%'",
    "GRANT SELECT, INSERT, UPDATE, DELETE ON `university_erp`.* TO 'app_portal'@'10.0.1.%'",
    "GRANT `app_readwrite`@`%` TO 'app_portal'@'10.0.1.%'",
  ],
  'analyst_madina@%': [
    "GRANT USAGE ON *.* TO 'analyst_madina'@'%'",
    "GRANT SELECT ON `analytics_warehouse`.* TO 'analyst_madina'@'%'",
    "GRANT `analytics_reader`@`%` TO 'analyst_madina'@'%'",
  ],
};

export const REFERENCE_ACTIVITIES: ActivityEvent[] = [
  {
    id: 'act-1',
    type: 'user',
    title: 'Пайдаланушы қосылды',
    detail: "CREATE USER 'analyst_madina'@'%' IDENTIFIED WITH caching_sha2_password",
    actor: 'root@localhost',
    timestamp: 'Бүгін, 14:22',
    source: 'session',
  },
  {
    id: 'act-2',
    type: 'privilege',
    title: 'Қол жеткізу құқығы өзгертілді',
    detail: "GRANT SELECT, INSERT, UPDATE ON `university_erp`.* TO 'app_portal'@'10.0.1.%'",
    actor: 'dba_aidos@%',
    timestamp: 'Бүгін, 13:45',
    source: 'session',
  },
  {
    id: 'act-3',
    type: 'role',
    title: 'Рөл тағайындалды',
    detail: "GRANT 'analytics_reader' TO 'analyst_madina'@'%'",
    actor: 'root@localhost',
    timestamp: 'Бүгін, 12:18',
    source: 'session',
  },
  {
    id: 'act-4',
    type: 'variable',
    title: 'Жүйелік айнымалы жаңартылды',
    detail: 'SET GLOBAL max_connections = 250',
    actor: 'root@localhost',
    timestamp: 'Кеше, 18:04',
    source: 'session',
  },
];

export const REFERENCE_VARIABLES: SystemVariable[] = [
  {
    name: 'max_connections',
    value: '151',
    scope: 'GLOBAL',
    category: 'Қосылымдар',
    description: 'Серверге бір уақытта рұқсат етілетін ең жоғарғы клиенттік қосылымдар саны.',
  },
  {
    name: 'max_allowed_packet',
    value: '67108864',
    scope: 'BOTH',
    category: 'Желі және пакеттер',
    description: 'Бір пакеттің немесе генерацияланған SQL жолының максималды өлшемі (64 MB).',
    unit: 'байт',
  },
  {
    name: 'wait_timeout',
    value: '28800',
    scope: 'BOTH',
    category: 'Таймауттар',
    description: 'Интерактивті емес қосылым жабылғанға дейін сервер күтетін белсенділіксіз уақыт (8 сағат).',
    unit: 'сек',
  },
  {
    name: 'interactive_timeout',
    value: '28800',
    scope: 'BOTH',
    category: 'Таймауттар',
    description: 'Интерактивті клиенттік қосылым (мысалы, mysql CLI) жабылғанға дейінгі күту уақыты.',
    unit: 'сек',
  },
  {
    name: 'innodb_buffer_pool_size',
    value: '134217728',
    scope: 'GLOBAL',
    category: 'Жады және InnoDB',
    description: 'InnoDB кестелері мен индекстерін кэштеуге бөлінетін жедел жады буферінің көлемі (128 MB).',
    unit: 'байт',
  },
  {
    name: 'sql_mode',
    value: 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION',
    scope: 'BOTH',
    category: 'SQL синтаксисі',
    description: 'SQL сұрауларының синтаксистік қатаңдығы мен деректерді тексеру ережелерін анықтайды.',
  },
  {
    name: 'port',
    value: '3306',
    scope: 'GLOBAL',
    category: 'Желі және пакеттер',
    description: 'MySQL сервері TCP/IP қосылымдарын тыңдайтын негізгі желілік порт.',
  },
  {
    name: 'character_set_server',
    value: 'utf8mb4',
    scope: 'BOTH',
    category: 'Кодтау және локаль',
    description: 'Сервердің әдепкі таңбалар жиыны (қазақша әріптерді толық қолдайтын UTF-8).',
  },
  {
    name: 'collation_server',
    value: 'utf8mb4_0900_ai_ci',
    scope: 'BOTH',
    category: 'Кодтау және локаль',
    description: 'Мәтінді сұрыптау және салыстыру ережелерінің әдепкі алгоритмі.',
  },
  {
    name: 'innodb_flush_log_at_trx_commit',
    value: '1',
    scope: 'GLOBAL',
    category: 'Жады және InnoDB',
    description: 'Әр транзакция аяқталған сайын журнал буферін дискіге жазу сенімділік режимі (ACID толық сақталады).',
  },
  {
    name: 'slow_query_log',
    value: 'ON',
    scope: 'GLOBAL',
    category: 'Журналдау',
    description: 'Ұзақ орындалатын сұрауларды тіркеу журналын қосу/өшіру параметрі.',
  },
  {
    name: 'long_query_time',
    value: '2.000000',
    scope: 'BOTH',
    category: 'Журналдау',
    description: 'Сұрауды баяу деп тану шегі (осы уақыттан асқан сұраулар журналға жазылады).',
    unit: 'сек',
  },
  {
    name: 'autocommit',
    value: 'ON',
    scope: 'SESSION',
    category: 'SQL синтаксисі',
    description: 'Әрбір жеке SQL операторын орындалғаннан кейін автоматты түрде бекіту режимі.',
  },
  {
    name: 'tmp_table_size',
    value: '16777216',
    scope: 'BOTH',
    category: 'Жады және InnoDB',
    description: 'Жадыда құрылатын ішкі уақытша кестелердің максималды өлшемі (16 MB).',
    unit: 'байт',
  },
];

export const SQL_PRESETS = [
  { label: 'Дерекқорлар тізімі (SHOW DATABASES)', sql: 'SHOW DATABASES;' },
  { label: 'Кестелер тізімі (SHOW TABLES)', sql: 'SHOW TABLES;' },
  { label: 'Сервер нұсқасы (SELECT VERSION)', sql: 'SELECT VERSION() AS version;' },
  { label: 'Ағымдағы пайдаланушы (SELECT USER)', sql: 'SELECT USER() AS active_user, CURRENT_USER() AS auth_user;' },
  { label: 'Белсенді үдерістер (SHOW PROCESSLIST)', sql: 'SHOW PROCESSLIST;' },
  { label: 'Жүйелік айнымалылар (SHOW VARIABLES)', sql: 'SHOW GLOBAL VARIABLES LIKE \'max_%\';' },
  {
    label: 'Пайдаланушылар мен плагиндер',
    sql: 'SELECT User, Host, plugin, account_locked FROM mysql.user ORDER BY User;',
  },
];

export const MYSQL_UTILITIES: CliUtility[] = [
  {
    id: 'mysql',
    command: 'mysql',
    subtitle: 'Интерактивті командалық жол клиенті',
    purpose: 'Серверге тікелей қосылып, SQL сұрауларын интерактивті немесе пакеттік режимде орындау.',
    description:
      'mysql — бұл MySQL серверімен жұмыс істеуге арналған негізгі мәтіндік клиенттік бағдарлама. Ол SQL сценарийлерін (.sql файлдарын) орындауға, дерекқорларды тексеруге және әкімшілік сұрауларды жіберуге мүмкіндік береді.',
    examples: [
      { cmd: 'mysql -u root -p', label: 'Жергілікті серверге root ретінде қосылу' },
      { cmd: 'mysql -h localhost -u admin -p', label: 'Хост пен әкімші тіркелгісін көрсетіп қосылу' },
      { cmd: 'mysql -u root -p university_erp < schema.sql', label: 'SQL скриптті дерекқорға импорттау' },
    ],
    parameters: [
      { flag: '-u, --user', meaning: 'MySQL серверіне қосылатын пайдаланушы аты' },
      { flag: '-p, --password', meaning: 'Құпиясөзді интерактивті түрде сұрату' },
      { flag: '-h, --host', meaning: 'MySQL сервері орналасқан хост немесе IP-мекенжай' },
      { flag: '-P, --port', meaning: 'TCP/IP порт нөмірі (әдепкі бойынша 3306)' },
      { flag: '-e, --execute', meaning: 'Интерактивті режимге кірмей-ақ SQL пәрменін орындау' },
    ],
    practicalCase:
      'Серверге SSH арқылы кірген соң, қолданба дерекқорына миграция скриптін тікелей жүктеу немесе шұғыл SELECT/ALTER пәрмендерін орындау кезінде қолданылады.',
  },
  {
    id: 'mysqladmin',
    command: 'mysqladmin',
    subtitle: 'Серверді әкімшілендіру және мониторинг',
    purpose: 'Сервердің күйін бақылау, кэшті тазарту, процестерді көру және серверді қауіпсіз тоқтату.',
    description:
      'mysqladmin — MySQL серверінің жұмыс қабілеттілігін тексеруге, қосылымдар мен ағындарды бақылауға, сондай-ақ дерекқорларды құру немесе өшіру сияқты басқару амалдарын орындауға арналған утилита.',
    examples: [
      { cmd: 'mysqladmin -u root -p version', label: 'Сервер нұсқасы мен негізгі статистиканы алу' },
      { cmd: 'mysqladmin -u root -p status', label: 'Қысқаша күй, uptime және сұрау санын көру' },
      { cmd: 'mysqladmin -u root -p processlist', label: 'Барлық белсенді қосылымдар тізімін шығару' },
      { cmd: 'mysqladmin -u root -p ping', label: 'Сервердің желілік қолжетімділігін тексеру' },
    ],
    parameters: [
      { flag: 'version', meaning: 'Сервер нұсқасы, жұмыс уақыты және сұрау жүктемесі туралы есеп' },
      { flag: 'status', meaning: 'Қысқаша өнімділік көрсеткіштерін бір жолда шығару' },
      { flag: 'processlist', meaning: 'Орындалып жатқан барлық ағындар мен сұраулар кестесі' },
      { flag: 'ping', meaning: 'mysqld сервері жауап берсе "mysqld is alive" хабарламасын қайтару' },
      { flag: 'flush-privileges', meaning: 'Қол жеткізу құқықтары кестелерін жадыға қайта жүктеу' },
    ],
    practicalCase:
      'Мониторинг скрипттерінде (cron немесе systemd healthcheck) сервердің істен шықпағанын автоматты тексеру және ілініп қалған процестерді анықтау үшін қолданылады.',
  },
  {
    id: 'mysqlcheck',
    command: 'mysqlcheck',
    subtitle: 'Кестелерді тексеру, жөндеу және оңтайландыру',
    purpose: 'Кестелердің бүтіндігін тексеру (CHECK), статистиканы талдау (ANALYZE) және дефрагментациялау (OPTIMIZE).',
    description:
      'mysqlcheck утилитасы сервер жұмысын тоқтатпай-ақ CHECK TABLE, REPAIR TABLE, ANALYZE TABLE және OPTIMIZE TABLE SQL пәрмендерін командалық жолдан орындауға мүмкіндік береді.',
    examples: [
      { cmd: 'mysqlcheck -u root -p --all-databases', label: 'Барлық дерекқордағы кестелерді кешенді тексеру' },
      { cmd: 'mysqlcheck -u root -p --check database_name', label: 'Нақты дерекқор кестелерінің бүтіндігін тексеру' },
      { cmd: 'mysqlcheck -u root -p --optimize database_name', label: 'Кестелерді оңтайландыру және бос орынды қайтару' },
    ],
    parameters: [
      { flag: '--all-databases', meaning: 'Сервердегі барлық дерекқорларды толық қамту' },
      { flag: '--check (-c)', meaning: 'Кестелердегі құрылымдық және индекс қателерін тексеру' },
      { flag: '--optimize (-o)', meaning: 'Өшірілген жолдардан қалған фрагментацияны жою' },
      { flag: '--analyze (-a)', meaning: 'Сұрау жоспарлаушысы үшін кілт таралуын жаңарту' },
      { flag: '--auto-repair', meaning: 'Зақымдалған кесте табылса, автоматты түрде жөндеу' },
    ],
    practicalCase:
      'Ірі көлемді DELETE операцияларынан кейін диск кеңістігін босату немесе электр қуаты үзілгеннен соң кесте индекстерін тексеру кезінде пайдаланылады.',
  },
  {
    id: 'mysqldump',
    command: 'mysqldump',
    subtitle: 'Дерекқорлардың резервтік көшірмесін жасау',
    purpose: 'Дерекқор құрылымы мен деректерін логикалық SQL файлы түрінде экспорттау.',
    description:
      'mysqldump — MySQL дерекқорларын, кестелерін, триггерлерін және сақталған процедураларын тасымалданатын SQL пәрмендері жиынтығы ретінде резервтік көшіруге арналған стандартты құрал.',
    examples: [
      { cmd: 'mysqldump -u root -p database_name > backup.sql', label: 'Бір дерекқордың резервтік көшірмесін жасау' },
      { cmd: 'mysqldump -u root -p --all-databases > all_backup.sql', label: 'Барлық сервер дерекқорларын толық көшіру' },
      { cmd: 'mysqldump -u root -p --single-transaction --routines university_erp > erp.sql', label: 'InnoDB кестелерін блоктамай дәл көшірме алу' },
    ],
    parameters: [
      { flag: '--all-databases (-A)', meaning: 'Барлық дерекқорларды (mysql жүйелік кестелерімен бірге) көшіру' },
      { flag: '--single-transaction', meaning: 'InnoDB кестелерін бұғаттамай консистентті сурет алу' },
      { flag: '--routines (-R)', meaning: 'Сақталған процедуралар мен функцияларды қоса экспорттау' },
      { flag: '--no-data (-d)', meaning: 'Тек кесте құрылымын (DDL) деректерсіз сақтау' },
    ],
    practicalCase:
      'Күнделікті түнгі резервтік көшірме алу, серверді жаңа нұсқаға көшіру немесе тестілеу ортасына дерекқор құрылымын тасымалдау барысында қолданылады.',
  },
  {
    id: 'mysqlshow',
    command: 'mysqlshow',
    subtitle: 'Дерекқор, кесте және баған метадеректерін көру',
    purpose: 'SQL сұрауларын жазбай-ақ дерекқорлар, кестелер, бағандар және индекстер құрылымын жылдам тексеру.',
    description:
      'mysqlshow — SHOW DATABASES, SHOW TABLES және SHOW COLUMNS пәрмендерінің командалық жолдағы ыңғайлы баламасы. Аргумент санына қарай сәйкес деңгейдегі құрылымды көрсетеді.',
    examples: [
      { cmd: 'mysqlshow -u root -p', label: 'Сервердегі барлық дерекқорлар тізімін көру' },
      { cmd: 'mysqlshow -u root -p database_name', label: 'Таңдалған дерекқордағы кестелерді шығару' },
      { cmd: 'mysqlshow -u root -p database_name table_name', label: 'Кесте бағандары мен дерек түрлерін көрсету' },
    ],
    parameters: [
      { flag: '--count', meaning: 'Әр кестедегі жолдар мен бағандар санын қоса көрсету' },
      { flag: '--keys (-k)', meaning: 'Кестенің бастапқы және қосалқы индекстерін шығару' },
      { flag: '--status (-i)', meaning: 'Кесте қозғалтқышы (InnoDB) және көлем ақпаратын көрсету' },
    ],
    practicalCase:
      'Терминалдан шықпай-ақ нақты кестенің баған типтерін, индекстерін немесе жолдар санын жылдам тексеру қажет болғанда тиімді.',
  },
  {
    id: 'perror',
    command: 'perror',
    subtitle: 'MySQL қате кодтарының анықтамасы',
    purpose: 'MySQL және ОЖ қайтарған сандық қате кодтарының (errno) нақты себебін бірден түсіндіру.',
    description:
      'perror утилитасы MySQL серверінің журналдарында немесе клиент жауаптарында кездесетін сандық қате кодтарын адам оқи алатын сипаттамаға түрлендіріп береді.',
    examples: [
      { cmd: 'perror 1062', label: 'Бірегей кілт қайталануы (Duplicate entry) қатесі' },
      { cmd: 'perror 1045', label: 'Қол жеткізуге тыйым салыну (Access denied) қатесі' },
      { cmd: 'perror 2002', label: 'Сокет немесе TCP арқылы серверге қосылу қатесі' },
    ],
    parameters: [
      { flag: '<error_code>', meaning: 'Анықтамасы қажет MySQL немесе операциялық жүйе қате коды' },
      { flag: '--verbose (-v)', meaning: 'Қосымша контекст пен қате санатын толық көрсету' },
    ],
    practicalCase:
      'Журнал файлынан (error.log) "Error 1062", "Error 1045" немесе "Error 2002" секілді кодтар табылғанда ақаудың түпкі себебін жылдам анықтау үшін қолданылады.',
  },
];

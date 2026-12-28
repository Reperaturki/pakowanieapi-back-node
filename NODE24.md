# Pakowanie na Node.js 24 LTS

## Wyniki audytu z 28.12.2026

Po fetchu utworzono lokalne gałęzie `modernization/node24` z origin/main. Frontend startuje z bccf791 (1 nowy commit), backend z 6349f33 (10 nowych commitów). Lokalne main pozostały na poprzednich wersjach. Środowisko weryfikacji to Windows, Node 24.22.3 i npm 11.9.0.

| Repozytorium | Critical | High | Moderate | Low | Po zmianie, pełny / produkcyjny |
|---|---:|---:|---:|---:|---:|
| pakowanie-front-vue | 1 | 17 | 8 | 3 | 0 / 0 |
| pakowanieapi-back-node | 1 | 18 | 8 | 6 | 0 / 0 |

Liczby dotyczą pakietów raportowanych przez npm audit dla lockfile, a nie liczby unikalnych CVE. Powtórz audyt przed wdrożeniem. Aktualizacje objęły m.in. axios, ws, socket.io-parser, lodash i parser XML. Bez opcji force. W CLI Prisma wymuszono poprawione wersje effect 3.22.1 i mysql2 3.26.1. Przy kolejnej aktualizacji sprawdź, czy można usunąć overrides i ponownie uruchom generowanie klienta, testy oraz audyt.

## Zmiany wpływające na utrzymanie

- Backend kompiluje TypeScript 7.1.2 w trybie strict do dist/server.js. npm start uruchamia Node. W trybie dev działa tsx watch. Usunięto ts-node, nodemon i niekompletne skrypty ESLint. Docker używa dwóch etapów Node 24, działa jako użytkownik node, bez PM2 w kontenerze i bez kopiowania .env.
- [Prisma 7](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) generuje klienta CommonJS w src/generated/prisma. Konfiguracja CLI jest w prisma.config.ts. CLI, adapter PostgreSQL i klient mają wspólną wersję 7.10.1. W npm CLI 8.0.1 wyprzedza najnowszy @prisma/client i adapter. Pozostawiono zgodny zestaw. Modele, typy kolumn i pliki migracji pozostały bez zmian. Generowanie klienta nie aktualizuje bazy.
- Adapter pg używa bezpośredniego URL PostgreSQL. Obsłużono schema, connection_limit i connect_timeout. Zweryfikuj TLS, zaufany certyfikat CA, limit puli i inne niestandardowe parametry na kopii bazy. Sterownik ma inne domyślne ustawienia niż Prisma 6. Nie wyłączaj weryfikacji certyfikatu. Zachowaj strefę czasową serwera, od której zależą priorytety kolejki i statystyki.
- [Express 5](https://expressjs.com/en/guide/migrating-5.html) ma inny parser zapytań i może pozostawić body niezdefiniowane. Jawnie zachowano poprzednią obsługę. Produkcja wymaga SECRET. Zachowaj jego wartość dla sesji. Zablokowano ścieżki wychodzące z katalogu logów i usunięto wypisywanie zawartości logów do konsoli. Brak zamówienia w HEAD /packing/start kończy się teraz odpowiedzią 404.
- ioredis 6 nadal korzysta z lokalnego Redis. MSSQL 12 zachowuje konfigurację Optimy. SOAP 1.15 i axios 1.23 zachowują dotychczasowe formaty wywołań. Formularze BaseLinkera używają wbudowanego node:querystring. Express-prom-bundle 9 używa @prometheus-io/client zamiast wycofanego prom-client. Porównaj metryki i dashboardy po zmianie.
- Frontend używa Vue 3.5, Pinia 4, Vue Router 5, VueUse 15, Vite 8 i Socket.IO Client 4.8.4. Usunięto zbędne biblioteki i nasłuchy pozostające po zmianie widoku. Zachowano aktywny komponent kodów kreskowych oraz jsbarcode. TypeScript 6.0.3 jest wymagany przez aktualną kombinację vue-tsc i TypeScript (7 nie eksportuje lib/tsc). Vite deklaruje zgodność z Sass 1, użyto 1.109.0. Typy Node w obu projektach pozostają na 24. Vite ostrzega o głównym pliku JS ok. 645 kB przed gzip.

## Weryfikacja i ryzyko

W obu repozytoriach sprawdzono npm ci, typecheck, build, test, npm audit, npm audit --omit=dev, składnię i diff. Sprawdzono też prisma validate. Wcześniej brakowało testów. Dodano 12 testów backendu i 2 frontendu. Obejmują m.in. uprawnienia Pinia, kolejkę rano i limit 6 godzin, kodowanie BaseLinkera, etykietę GLS, limity DPD, gabaryt InPost oraz nazwy i dane zdarzeń Socket.IO. Testy korzystają z atrap. Nie uruchomiono usług, migracji, kontenera ani wdrożenia. Nie sprawdzono wyglądu w przeglądarce ani prawdziwej wymiany danych.

**Przed produkcją** sprawdź w izolowanym środowisku ze zanonimizowaną kopią PostgreSQL, oddzielnym Redis, testową Optimą i kontami testowymi lub symulatorami przewoźników. Nie kieruj testowego UI na produkcję. Domyślne proxy Vite /api wskazuje na publiczne API.

1. Porównaj schemat kopii z aktualnym modelem, zwłaszcza countryCode i precyzję wymiarów produktów. W origin/main są wcześniejsze migracje. Jeśli baza ich nie zawiera, wstrzymaj wydanie i przygotuj oddzielny plan aktualizacji. Ta modernizacja nie wymaga nowych migracji.
2. Sprawdź logowanie, odnowienie istniejącej sesji, wylogowanie, tryb sudo, role oraz widoczność braków. Porównaj statystyki, wykresy, druk kodów i oba motywy.
3. Na testowych zamówieniach sprawdź dodanie, start, anulowanie, zakończenie, timeout i priorytety RO/Orlen. Otwórz dwa stanowiska i sprawdź powiadomienia po zmianie widoku i ponownym połączeniu. Zweryfikuj mapowania przewoźników, wagę, wymiary oraz PDF GLS 160×100 i przepływy DPD/InPost. Nie powtarzaj w ciemno operacji tworzenia przesyłki.
4. **Ryzyka poza npm** obejmują trasy HEAD zmieniające stan bez middleware logowania, POST /warehouse/mark-as-done, Socket.IO bez uwierzytelnienia, publicznie dostępne w aplikacji /metrics, trust proxy ustawione na true i encrypt=false dla Optimy. Nie wiadomo, co filtruje obecna infrastruktura. Ogranicz dostęp do portu Node i metryk, weryfikuj źródła webhooków na proxy, nadpisuj nagłówki X-Forwarded-* i sprawdź izolację sieci. CORS nie zastępuje kontroli dostępu. Uzgodnij autoryzację zdarzeń i szyfrowanie SQL z operatorami przed zmianą kontraktów. Sprawdź także retencję logów zawierających parametry żądań.

## Wdrożenie na Linuksie z jedną instancją PM2

Przykład zakłada Bash, nvm, PM2, działający reverse proxy HTTPS i osobne katalogi wydań. Dostosuj ścieżki, nazwę procesu, port oraz adres API. Wykonuj jako użytkownik usługi. Zapisz dotychczasowe polecenie startowe, wersję Node, katalog roboczy, konfigurację proxy, lokalizację UI i sekrety w zabezpieczonym miejscu. Zachowaj działające poprzednie wydanie wraz z node_modules. Zweryfikuj dostępność kopii zapasowej.

1. Po przeglądzie opublikuj obie lokalne gałęzie poleceniem `git push -u origin modernization/node24` w każdym repozytorium albo przekaż dwa archiwa zatwierdzonych commitów. Na serwerze użyj dokładnie przejrzanych SHA. Poniżej podstaw je w zmiennych i przyjmij, że istnieją już dwa klony w /srv/git.

~~~bash
set -e
nvm install 24
nvm use 24
node -v
npm -v
command -v pm2 >/dev/null || npm install -g pm2
pm2 --version
pm2 list
pm2 describe pakowanie-api
API_SHA='WSTAW_SHA_BACKENDU'
UI_SHA='WSTAW_SHA_FRONTENDU'
RELEASE="/srv/pakowanie/releases/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$RELEASE"
git -C /srv/git/pakowanieapi-back-node fetch origin
git -C /srv/git/pakowanie-front-vue fetch origin
git -C /srv/git/pakowanieapi-back-node worktree add --detach "$RELEASE/api" "$API_SHA"
git -C /srv/git/pakowanie-front-vue worktree add --detach "$RELEASE/ui" "$UI_SHA"
~~~

2. Używaj tego samego użytkownika i PM2_HOME. Nie restartuj innych aplikacji. Buduj przed podpięciem produkcyjnych sekretów. Ustaw publiczny adres API używany dotąd przez axios i Socket.IO. Vite zapisze go w plikach JS.

~~~bash
unset NODE_ENV
cd "$RELEASE/api"
npm ci --include=dev
npm run typecheck
npm run build
npm test
npm audit
npm audit --omit=dev
node --check dist/server.js

cd "$RELEASE/ui"
npm ci --include=dev
npm run typecheck
npm test
npm audit
npm audit --omit=dev
VITE_API_URL=https://api.reperaturki.pl npm run build
~~~

3. Przygotuj /srv/pakowanie/shared/api.env z prawami 600 dla użytkownika usługi. Porównaj z .env.example. Wymagane są NODE_ENV=production, PORT, SECRET, PROD_FRONTEND_URL, DATABASE_URL, DATABASE_ADDRESS, DATABASE_PORT, DATABASE_USERNAME, DATABASE_PASSWORD, DATABASE_NAME, BASELINKER_API_TOKEN, BASELINKER_INVENTORY_ID, GLS_WSDL, GLS_LOGIN, GLS_PASSWORD i ustawienia SHORTAGES_REPORTER_SERVER/PORT. Zachowaj poprzednie wartości. Nie umieszczaj sekretów w VITE_*. Zweryfikuj lokalny Redis na 6379. Zapewnij prawa zapisu do src/logs i src/access.log. Przy osobnych wydaniach zachowaj poprzednie logi lub podepnij wspólny katalog przed startem.

4. Po udanej próbie na środowisku testowym zaplanuj krótką przerwę. Poczekaj na zakończenie operacji i wstrzymaj dopływ webhooków w uzgodniony sposób. Nie uruchamiaj dwóch konsumentów równolegle. Poniżej stary proces pozostaje zatrzymany do czasu weryfikacji nowego. Jeśli nazwa pakowanie-api-node24 jest zajęta, wybierz nową.

~~~bash
cd "$RELEASE/api"
ln -s /srv/pakowanie/shared/api.env .env
pm2 stop pakowanie-api
NODE_ENV=production pm2 start dist/server.js --name pakowanie-api-node24 \
  --cwd "$RELEASE/api" --interpreter "$(command -v node)" --time
pm2 describe pakowanie-api-node24
pm2 logs pakowanie-api-node24 --lines 50 --nostream
curl -fsS http://127.0.0.1:4000/
curl -fsS http://127.0.0.1:4000/metrics | head
~~~

5. Oczekuj jednej instancji w trybie fork, odpowiedzi Up and running i braku restartów. Sprawdź połączenie przez proxy, ciasteczka Secure i przekazywanie Upgrade dla /socket.io/. Dopiero wtedy przełącz katalog statyczny na ui/dist. Przykład wymaga, aby /srv/pakowanie/www było dotychczasowym linkiem symbolicznym używanym przez serwer WWW i zachowanego fallbacku SPA do index.html.

~~~bash
OLD_UI=$(readlink -f /srv/pakowanie/www)
test -L /srv/pakowanie/www
ln -s "$RELEASE/ui/dist" "$RELEASE/www-next"
mv -Tf "$RELEASE/www-next" /srv/pakowanie/www
~~~

6. Zweryfikuj logowanie, stan kolejki i połączenie Socket.IO. Wznów ruch, obserwuj błędy API, metryki, sesje i liczbę wydruków. Po akceptacji zapisz stan przez `pm2 save`. Sprawdź ścieżkę Node w usłudze startowej PM2 po zmianie wersji. Nie wykonuj db push, migrate reset ani migrate deploy w ramach tej procedury.

### Wycofanie

Wstrzymaj ruch jak przy przełączeniu. Zatrzymaj nowy proces i uruchom stary z poprzednim interpreterem oraz konfiguracją. Jeżeli UI zostało przełączone, przywróć zapisany cel linku. Poniższe polecenia zakładają tę samą sesję Bash.

~~~bash
pm2 stop pakowanie-api-node24
pm2 restart pakowanie-api
ln -s "$OLD_UI" "$RELEASE/www-rollback"
mv -Tf "$RELEASE/www-rollback" /srv/pakowanie/www
pm2 list
curl -fsS http://127.0.0.1:4000/
pm2 save
~~~

Po kontroli kolejki i sesji wznów ruch. Nie cofaj danych. Porównaj identyfikatory przesyłek z BaseLinkerem przed ponowieniem przerwanych operacji.

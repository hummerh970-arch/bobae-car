# Ubuntu VPS 설정

이 설정은 `121.78.125.73`에서 보배드림 매물 가져오기 API만 운영합니다. PostgreSQL·Redis에는 연결하지 않으며, 가져온 사진을 서버 디스크에 저장하지 않습니다.

## 1. Node.js와 앱 설치

서버에서 실행합니다. SSH 비밀번호를 이 저장소나 앱 설정에 기록하지 마세요.

```bash
sudo apt update
sudo apt install -y ca-certificates curl git nginx snapd
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo git clone --depth 1 https://github.com/hummerh970-arch/bobae-car.git /opt/bobae-car
sudo useradd --system --home /opt/bobae-car --shell /usr/sbin/nologin bobae-import
sudo chown -R root:bobae-import /opt/bobae-car
sudo chmod -R g+rX /opt/bobae-car
sudo cp /opt/bobae-car/deploy/bobae-import.service /etc/systemd/system/bobae-import.service
sudo systemctl daemon-reload
sudo systemctl enable --now bobae-import
```

## 2. HTTP 검증 경로와 IP 인증서

IP 인증서는 유효기간이 약 6일입니다. Certbot 5.4 이상, 자동 갱신 타이머, 갱신 후 Nginx 재시작 동작까지 확인해야 합니다. Let's Encrypt도 IP 인증서는 `shortlived` 프로필로 발급하고 갱신 자동화를 설정하도록 안내합니다.

```bash
sudo snap install core
sudo snap refresh core
sudo snap install --classic certbot
sudo ln -sf /snap/bin/certbot /usr/local/bin/certbot
sudo mkdir -p /var/www/html/.well-known/acme-challenge
```

기존 사이트의 HTTP 서버 설정을 그대로 유지하고, 그 서버 블록 안에 `deploy/nginx-acme-location.conf` 내용을 추가합니다. 별도 80 포트 서버 블록을 만들어 기존 웹사이트를 가리지 않도록 합니다.

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --staging --cert-name bobae-ip-staging --preferred-profile shortlived --webroot --webroot-path /var/www/html --ip-address 121.78.125.73
```

스테이징 검증이 성공하면 `--staging`과 `--cert-name bobae-ip-staging`을 빼고 실제 인증서를 발급합니다. Let's Encrypt 약관과 이메일 입력은 서버 관리자가 직접 확인합니다.

```bash
sudo certbot certonly --preferred-profile shortlived --webroot --webroot-path /var/www/html --ip-address 121.78.125.73
```

## 3. HTTPS 프록시와 자동 갱신

인증서가 발급된 후 API 전용 HTTPS 설정을 추가합니다. 기존 443 HTTPS 사이트가 이미 있으면 새 server block을 별도로 추가하지 말고, 그 기존 HTTPS server block 안에 두 `location` 블록을 병합해 기존 사이트를 보존합니다. 인증서 자동 갱신 타이머가 존재하는지 확인하고, 아래 배포 훅이 갱신된 인증서를 읽도록 Nginx를 재시작합니다.

```bash
sudo cp /opt/bobae-car/deploy/nginx-bobae-import.conf /etc/nginx/sites-available/bobae-import
sudo ln -sf /etc/nginx/sites-available/bobae-import /etc/nginx/sites-enabled/bobae-import
sudo install -d -m 755 /etc/letsencrypt/renewal-hooks/deploy
sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx >/dev/null <<'EOF'
#!/bin/sh
/usr/bin/systemctl reload nginx
EOF
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx
sudo nginx -t && sudo systemctl reload nginx
systemctl list-timers --all | grep -i certbot
sudo certbot renew --dry-run
```

인증서 검증용 HTTP 80, API용 HTTPS 443 포트가 외부에서 접근 가능해야 합니다. 마지막으로 `https://121.78.125.73/api/listing-import/status`가 `{"ready":true,...}`를 반환하는지 확인합니다. GitHub Pages의 보배카에서 가져오기 버튼이 활성화되면 연결된 것입니다.

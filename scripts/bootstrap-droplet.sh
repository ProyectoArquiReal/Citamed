#!/usr/bin/env bash
# ==============================================================================
# Bootstrap de Servidor Ubuntu (DigitalOcean Droplet — IaaS) para Citamed
# ==============================================================================
# ¿Qué hace este script?
#   Prepara un Droplet Ubuntu 22.04/24.04 recién creado para producción:
#     1. Actualiza paquetes del sistema operativo (responsabilidad del usuario en IaaS).
#     2. Instala Docker Engine y Docker Compose v2 oficial.
#     3. Configura el firewall UFW abriendo únicamente SSH (22), HTTP (80) y HTTPS (443).
#     4. Crea un archivo swap de 2 GB para evitar caídas por falta de RAM (OOM) en
#        Droplets económicos de 1-2 GB RAM.
#     5. Prepara la carpeta `/opt/citamed` lista para clonar el repositorio.
#
# Uso (como root en el Droplet recién creado):
#   bash scripts/bootstrap-droplet.sh
# ==============================================================================

set -euo pipefail

echo ">>> [1/5] Actualizando sistema operativo..."
apt-get update -y
apt-get upgrade -y
apt-get install -y ca-certificates curl gnupg git ufw

echo ">>> [2/5] Instalando Docker Engine + Docker Compose v2..."
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
else
  echo "Docker ya está instalado: $(docker --version)"
fi

echo ">>> [3/5] Configurando Firewall UFW (solo puertos 22, 80 y 443)..."
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment "SSH"
ufw allow 80/tcp comment "HTTP (redireccion a HTTPS / ACME)"
ufw allow 443/tcp comment "HTTPS"
ufw allow 443/udp comment "HTTP/3 QUIC"
ufw --force enable

echo ">>> [4/5] Configurando Swap de 2 GB (protección contra OOM en Droplet pequeño)..."
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
else
  echo "Swap ya configurado."
fi

echo ">>> [5/5] Creando usuario 'deploy' (sin root) y preparando /opt/citamed..."
if ! id -u deploy >/dev/null 2>&1; then
  useradd -m -s /bin/bash -G docker deploy
fi
if [ -f /root/.ssh/authorized_keys ]; then
  mkdir -p /home/deploy/.ssh
  cp /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
  chown -R deploy:deploy /home/deploy/.ssh
  chmod 700 /home/deploy/.ssh
  chmod 600 /home/deploy/.ssh/authorized_keys
fi
mkdir -p /opt/citamed
chown -R deploy:deploy /opt/citamed
echo "✅ Servidor listo. Siguiente paso (como usuario deploy):"
echo "   1) git clone https://github.com/ProyectoArquiReal/Citamed.git /opt/citamed"
echo "   2) cd /opt/citamed && cp infra/docker/.env.prod.example infra/docker/.env.prod"
echo "   3) Editar infra/docker/.env.prod con secretos reales y ejecutar docker compose up -d --build"

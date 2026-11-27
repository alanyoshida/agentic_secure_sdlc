CLUSTER_NAME := poc-secure-sdlc
NODE := $(CLUSTER_NAME)-control-plane

.PHONY: bootstrap teardown cluster node-hosts status urls site-dev site-build showcase showcase-clean

## Sobe o ambiente completo (idempotente)
bootstrap: cluster
	./scripts/bootstrap.sh

## Cria o cluster kind se nao existir
cluster:
	@if kind get clusters 2>/dev/null | grep -qx "$(CLUSTER_NAME)"; then \
		echo "==> Cluster '$(CLUSTER_NAME)' ja existe, pulando criacao"; \
	else \
		kind create cluster --config kind.yaml; \
	fi
	@kubectl wait --for=condition=Ready node/$(NODE) --timeout=180s

## Destroi o ambiente completamente
teardown:
	@if kind get clusters 2>/dev/null | grep -qx "$(CLUSTER_NAME)"; then \
		kind delete cluster --name $(CLUSTER_NAME); \
	else \
		echo "==> Cluster '$(CLUSTER_NAME)' nao existe, nada a fazer"; \
	fi

## Mapeia os FQDNs do Harbor no /etc/hosts do no (containerd nao usa CoreDNS)
## harbor: endpoint nginx de push/pull; harbor-core: realm do token de auth
## Uso: make node-hosts (apos instalar o Harbor)
node-hosts:
	@HARBOR_IP=$$(kubectl get svc harbor -n harbor -o jsonpath='{.spec.clusterIP}' 2>/dev/null); \
	CORE_IP=$$(kubectl get svc harbor-core -n harbor -o jsonpath='{.spec.clusterIP}' 2>/dev/null); \
	if [ -z "$$HARBOR_IP" ] || [ -z "$$CORE_IP" ]; then echo "==> Services do Harbor nao encontrados (Harbor instalado?)"; exit 1; fi; \
	docker exec $(NODE) sh -c "grep -v 'harbor.*.harbor.svc.cluster.local' /etc/hosts > /tmp/hosts.tmp; cat /tmp/hosts.tmp > /etc/hosts; echo '$$HARBOR_IP harbor.harbor.svc.cluster.local' >> /etc/hosts; echo '$$CORE_IP harbor-core.harbor.svc.cluster.local' >> /etc/hosts"; \
	echo "==> No $(NODE):"; \
	echo "    harbor.harbor.svc.cluster.local      -> $$HARBOR_IP"; \
	echo "    harbor-core.harbor.svc.cluster.local -> $$CORE_IP"

## Panorama do ambiente
status:
	@kubectl get nodes
	@echo
	@kubectl get pods -A --field-selector=status.phase!=Succeeded 2>/dev/null | grep -v Completed || true

## URLs de acesso a partir do host (IP do no kind + NodePorts)
urls:
	@NODE_IP=$$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' $(NODE)); \
	GL_PORT=$$(kubectl get svc gitlab-webservice-default -n gitlab -o jsonpath='{.spec.ports[?(@.port==8181)].nodePort}' 2>/dev/null); \
	H_PORT=$$(kubectl get svc harbor -n harbor -o jsonpath='{.spec.ports[?(@.port==80)].nodePort}' 2>/dev/null); \
	AC_PORT=$$(kubectl get svc argocd-server -n argocd -o jsonpath='{.spec.ports[?(@.port==80)].nodePort}' 2>/dev/null); \
	AW_PORT=$$(kubectl get svc argo-workflows-server -n cicd -o jsonpath='{.spec.ports[?(@.port==2746)].nodePort}' 2>/dev/null); \
	echo "GitLab:   http://$$NODE_IP:$$GL_PORT  (root / senha: kubectl get secret gitlab-gitlab-initial-root-password -n gitlab -o jsonpath='{.data.password}' | base64 -d)"; \
	echo "Harbor:   http://$$NODE_IP:$$H_PORT  (admin / Harbor12345)"; \
	echo "ArgoCD:   http://$$NODE_IP:$$AC_PORT  (admin / senha: kubectl get secret argocd-initial-admin-secret -n argocd -o jsonpath='{.data.password}' | base64 -d)"; \
	echo "Argo UI:  http://$$NODE_IP:$$AW_PORT  (sem login)"

## Site publico (site/, Astro Starlight - change showcase-docs-site)
site/node_modules: site/package-lock.json
	cd site && npm ci
	@touch site/node_modules

## Servidor local do site com recarga automatica (en em /, pt-br em /pt-br/)
site-dev: site/node_modules
	cd site && npm run dev

## Build estatico identico ao publicado (paridade de idiomas + links validados)
site-build: site/node_modules
	cd site && npm run build

## Captura dos screenshots do site (scripts/showcase, Playwright + Chrome do sistema)
## Orquestra os cenarios no cluster local; consome tokens do LLM (review + agente)
scripts/showcase/node_modules: scripts/showcase/package-lock.json
	cd scripts/showcase && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci
	@touch scripts/showcase/node_modules

showcase: scripts/showcase/node_modules
	cd scripts/showcase && npm run capture

## Remove recursos de demonstracao deixados por uma captura interrompida
showcase-clean: scripts/showcase/node_modules
	cd scripts/showcase && npm run clean

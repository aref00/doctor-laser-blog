#!/bin/sh
set -eu

redirects_file="${REDIRECTS_FILE:-/var/deploy/blog/dist/blog/_redirects}"
nginx_map_file="${NGINX_MAP_FILE:-/etc/nginx/conf.d/blog_redirects.map}"

awk '$1 !~ /^#/ && NF >= 2 { sub(/!$/, "", $3); print $1 " " $2 ";" }' \
	"$redirects_file" > "$nginx_map_file"

nginx -t && nginx -s reload

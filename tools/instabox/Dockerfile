FROM php:8.5-fpm

RUN apt-get update \
    && apt-get install -y --no-install-recommends libpng-dev libjpeg62-turbo-dev libfreetype6-dev libpq-dev libzip-dev libonig-dev libicu-dev unzip \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j2 bcmath gd intl mbstring pdo_pgsql pgsql zip \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
RUN printf 'upload_max_filesize=6M\npost_max_size=8M\nmemory_limit=256M\nexpose_php=Off\n' > /usr/local/etc/php/conf.d/jurnal.ini

USER 1000:1000

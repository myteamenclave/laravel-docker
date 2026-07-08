FROM php:8.2-fpm

# Install system dependencies
RUN apt-get update && apt-get install -y \
    libpng-dev \
    libjpeg62-turbo-dev \
    libfreetype6-dev \
    libonig-dev \
    libzip-dev \
    libxml2-dev \
    curl \
    unzip \
    git \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Configure gd with JPEG and FreeType support (required in PHP 8.x)
RUN docker-php-ext-configure gd \
        --with-freetype \
        --with-jpeg

# Install PHP extensions
# Note: ctype and tokenizer are core extensions already compiled into PHP.
# opcache is pre-compiled; use docker-php-ext-enable instead of install.
RUN docker-php-ext-install \
    pdo_mysql \
    mbstring \
    xml \
    dom \
    zip \
    bcmath \
    gd \
    && docker-php-ext-enable opcache

# Install PECL redis extension
RUN pecl install redis \
    && docker-php-ext-enable redis

# Install Composer 2
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

# Ensure Laravel writable directories exist and are owned by www-data
RUN mkdir -p storage/framework/views storage/framework/cache storage/framework/sessions \
        storage/app/public storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache

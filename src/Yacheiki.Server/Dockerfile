FROM --platform=$BUILDPLATFORM node:26-bookworm-slim AS node

FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

RUN apt-get update \
    && apt-get install -y --no-install-recommends libatomic1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm/ /usr/local/lib/node_modules/npm/
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm

COPY Directory.Build.props ./
COPY Yacheiki.Server/Yacheiki.Server.csproj Yacheiki.Server/
COPY yacheiki.client/yacheiki.client.esproj yacheiki.client/package.json yacheiki.client/
RUN dotnet restore Yacheiki.Server/Yacheiki.Server.csproj

COPY Yacheiki.Server/ Yacheiki.Server/
COPY yacheiki.client/ yacheiki.client/
ARG BUILD_VERSION=0.0.0-dev
RUN VITE_APP_VERSION="$BUILD_VERSION" dotnet publish Yacheiki.Server/Yacheiki.Server.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false /p:Version="$BUILD_VERSION"

FROM node:26-bookworm-slim AS runtime-node

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
RUN apt-get update \
    && apt-get install -y --no-install-recommends libatomic1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=runtime-node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
LABEL org.opencontainers.image.title="Yacheiki" \
      org.opencontainers.image.licenses="MIT"
EXPOSE 8080
ENV ASPNETCORE_HTTP_PORTS=8080
COPY --from=build /app/publish/ ./
USER $APP_UID
ENTRYPOINT ["dotnet", "Yacheiki.Server.dll"]

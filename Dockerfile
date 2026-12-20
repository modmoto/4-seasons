FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS base
WORKDIR /app
EXPOSE 80

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY ["src/FourSeasons.Adapters.Geodata/FourSeasons.Adapters.Geodata.csproj", "src/FourSeasons.Adapters.Geodata/"]
COPY ["src/FourSeasons.Adapters.Mauk/FourSeasons.Adapters.Mauk.csproj", "src/FourSeasons.Adapters.Mauk/"]
COPY ["src/FourSeasons.Adapters.Mcp/FourSeasons.Adapters.Mcp.csproj", "src/FourSeasons.Adapters.Mcp/"]
COPY ["src/FourSeasons.Adapters.Mongo/FourSeasons.Adapters.Mongo.csproj", "src/FourSeasons.Adapters.Mongo/"]
COPY ["src/FourSeasons.Adapters.Rest/FourSeasons.Adapters.Rest.csproj", "src/FourSeasons.Adapters.Rest/"]
COPY ["src/FourSeasons.Adapters.Sync/FourSeasons.Adapters.Sync.csproj", "src/FourSeasons.Adapters.Sync/"]
COPY ["src/FourSeasons.Application/FourSeasons.Application.csproj", "src/FourSeasons.Application/"]
COPY ["src/FourSeasons.Contracts/FourSeasons.Contracts.csproj", "src/FourSeasons.Contracts/"]
COPY ["src/FourSeasons.Domain/FourSeasons.Domain.csproj", "src/FourSeasons.Domain/"]
COPY ["src/FourSeasons.Web/FourSeasons.Web.csproj", "src/FourSeasons.Web/"]
RUN dotnet restore "src/FourSeasons.Adapters.Rest/FourSeasons.Adapters.Rest.csproj"
RUN dotnet restore "src/FourSeasons.Adapters.Sync/FourSeasons.Adapters.Sync.csproj"
COPY . .

FROM build AS publish
RUN dotnet publish "src/FourSeasons.Adapters.Rest/FourSeasons.Adapters.Rest.csproj" -c Release -o /app/publish/rest
RUN dotnet publish "src/FourSeasons.Adapters.Sync/FourSeasons.Adapters.Sync.csproj" -c Release -o /app/publish/sync

FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .
COPY docker-entrypoint.sh .
# app (API + Blazor WASM)
ENV ASPNETCORE_HTTP_PORTS=80
# sync process: only reachable inside the container, its /sync/* URLs have no login
ENV SYNC_URLS=http://127.0.0.1:5090
USER $APP_UID
ENTRYPOINT ["bash", "docker-entrypoint.sh"]

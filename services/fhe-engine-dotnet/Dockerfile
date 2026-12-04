# syntax=docker/dockerfile:1.7
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Directory.Build.props ./
COPY VaultMeshFhe.sln ./
COPY src/VaultMeshFhe.Core/VaultMeshFhe.Core.csproj src/VaultMeshFhe.Core/
COPY src/VaultMeshFhe.Api/VaultMeshFhe.Api.csproj src/VaultMeshFhe.Api/
COPY tests/VaultMeshFhe.Tests/VaultMeshFhe.Tests.csproj tests/VaultMeshFhe.Tests/
RUN dotnet restore VaultMeshFhe.sln

COPY src/ src/
RUN dotnet publish src/VaultMeshFhe.Api/VaultMeshFhe.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:5080
ENV DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 5080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["sh", "-c", "curl -fsS http://127.0.0.1:5080/health || exit 1"]

ENTRYPOINT ["dotnet", "VaultMeshFhe.Api.dll"]

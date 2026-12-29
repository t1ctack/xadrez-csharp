FROM mcr.microsoft.com/dotnet/sdk:10.0 AS montagem
WORKDIR /codigo
COPY src/Xeque.Motor/ src/Xeque.Motor/
COPY src/Xeque.Api/ src/Xeque.Api/
RUN dotnet publish src/Xeque.Api -c Release -o /pronto

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=montagem /pronto .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Xeque.Api.dll"]

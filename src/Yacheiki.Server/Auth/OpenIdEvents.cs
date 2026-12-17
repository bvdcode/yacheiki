// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Vadim Belov <https://belov.us>

using EasyExtensions.Mediator;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.WebUtilities;
using System.Security.Claims;
using Yacheiki.Server.Handlers.Auth.OpenId;
using Yacheiki.Server.Models;

namespace Yacheiki.Server.Auth
{
    internal static class OpenIdEvents
    {
        public static string FailureLocation(string? linkSession, string? returnUri = null)
        {
            string destination = linkSession is null ? returnUri ?? "/" : "/profile";
            return QueryHelpers.AddQueryString(destination, "openid", "failed");
        }

        public static Task RedirectAsync(RedirectContext context, OpenIdConfiguration? configuration)
        {
            if (configuration is null)
            {
                context.Response.Redirect(FailureLocation(context.Properties.GetString(OpenIdOptions.LinkSessionKey), context.Properties.RedirectUri));
                context.HandleResponse();
                return Task.CompletedTask;
            }

            context.ProtocolMessage.RedirectUri = configuration.CallbackUrl;
            context.Properties.Items[OpenIdOptions.RevisionKey] = configuration.Revision.ToString();
            return Task.CompletedTask;
        }

        public static async Task CompleteAsync(TicketReceivedContext context)
        {
            context.HandleResponse();
            ClaimsPrincipal? identity = context.Principal;
            string? issuer = identity?.FindFirstValue("iss");
            string? subject = identity?.FindFirstValue("sub");
            string? linkSession = context.Properties?.GetString(OpenIdOptions.LinkSessionKey);
            string failureLocation = FailureLocation(linkSession, context.ReturnUri);
            if (string.IsNullOrEmpty(issuer) || string.IsNullOrEmpty(subject)
                || issuer.Length > 512 || subject.Length > 255
                || !Guid.TryParse(context.Properties?.GetString(OpenIdOptions.RevisionKey), out Guid revision))
            {
                context.Response.Redirect(failureLocation);
                return;
            }

            HttpContext http = context.HttpContext;
            Guid? linkUserId = null;
            if (linkSession is not null)
            {
                AuthenticateResult current = await http.AuthenticateAsync(Session.Scheme);
                if (current.Principal?.FindFirstValue(Session.SessionIdClaim) != linkSession
                    || Session.GetUserId(current.Principal) is not Guid userId)
                {
                    context.Response.Redirect(failureLocation);
                    return;
                }
                linkUserId = userId;
            }

            IMediator mediator = http.RequestServices.GetRequiredService<IMediator>();
            string? pictureUrl = ReadPictureUrl(identity?.FindFirstValue("picture"));
            string? username = identity?.FindFirstValue("preferred_username") ?? identity?.FindFirstValue("name");
            User? user = await mediator.Send(new ResolveOpenIdAccount(revision, issuer, subject, linkUserId, pictureUrl, username),
                http.RequestAborted);
            if (user is null)
            {
                context.Response.Redirect(failureLocation);
                return;
            }

            if (linkUserId is null)
            {
                await Session.SignInAsync(http, user, context.Properties?.GetString("timeZone"), SignInMethod.OpenId);
            }
            string destination = context.ReturnUri ?? "/";
            context.Response.Redirect(linkUserId is null ? destination : "/profile?openid=linked");
        }

        private static string? ReadPictureUrl(string? value)
        {
            if (value is null || value.Length > ExternalIdentity.PictureUrlMaxLength
                || !Uri.TryCreate(value, UriKind.Absolute, out Uri? uri)
                || uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length != 0)
            {
                return null;
            }
            return value;
        }

        public static Task FailAsync(RemoteFailureContext context)
        {
            context.HandleResponse();
            context.Response.Redirect(FailureLocation(context.Properties?.GetString(OpenIdOptions.LinkSessionKey), context.Properties?.RedirectUri));
            return Task.CompletedTask;
        }
    }
}
